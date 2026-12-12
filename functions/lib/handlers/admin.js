"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.adminRejectPreview = exports.adminConfirmPreview = exports.adminCheckPreviewStatus = exports.adminStartPipelineMesh = exports.adminRegeneratePipelineImage = exports.checkAllProviderBalances = exports.getUserTransactions = exports.deductCredits = exports.listAllPipelines = exports.listUsers = exports.getAdminStats = exports.checkRodinBalance = exports.updateUserTier = exports.addCredits = void 0;
const functions = __importStar(require("firebase-functions/v1"));
const admin = __importStar(require("firebase-admin"));
const client_1 = require("../rodin/client");
const client_2 = require("../providers/meshy/client");
const client_3 = require("../providers/tripo/client");
const factory_1 = require("../providers/factory");
const multi_view_generator_1 = require("../gemini/multi-view-generator");
const mode_configs_1 = require("../gemini/mode-configs");
const storage_1 = require("../storage");
const storage_validation_1 = require("../utils/storage-validation");
const db = admin.firestore();
function parsePaginationValue(value, fallback, minimum, maximum, field) {
    if (value === undefined || value === null)
        return fallback;
    if (!Number.isInteger(value) || value < minimum || value > maximum) {
        throw new functions.https.HttpsError('invalid-argument', `${field} must be an integer between ${minimum} and ${maximum}`);
    }
    return value;
}
// ============================================
// Helper Functions
// ============================================
/**
 * Upload image to storage and get URL
 */
async function uploadImageToStorage(base64, mimeType, storagePath) {
    return (0, storage_1.uploadBase64)(base64, storagePath, mimeType);
}
/**
 * Get file extension from MIME type
 */
function getExtensionFromMimeType(mimeType) {
    const mimeMap = {
        'image/png': 'png',
        'image/jpeg': 'jpg',
        'image/webp': 'webp',
    };
    return mimeMap[mimeType] || 'png';
}
/**
 * Check if the current user is an admin by checking their role in Firestore
 *
 * User document should have: { role: 'admin' | 'user' }
 * Set role to 'admin' directly in Firebase Console to grant admin access
 */
async function isAdmin(context) {
    if (!context.auth)
        return false;
    const userDoc = await db.collection('users').doc(context.auth.uid).get();
    if (!userDoc.exists)
        return false;
    const role = userDoc.data()?.role;
    return role === 'admin';
}
async function adjustCredits(data, adminId, operation) {
    const { targetUserId, amount, reason } = data || {};
    if (typeof targetUserId !== 'string' || !targetUserId.trim() || targetUserId.length > 128 || targetUserId.includes('/')) {
        throw new functions.https.HttpsError('invalid-argument', 'Invalid target user ID');
    }
    if (!Number.isSafeInteger(amount) || amount <= 0) {
        throw new functions.https.HttpsError('invalid-argument', 'Amount must be a positive safe integer');
    }
    if (reason !== undefined && typeof reason !== 'string') {
        throw new functions.https.HttpsError('invalid-argument', 'Reason must be text');
    }
    if (operation === 'deduct' && !reason?.trim()) {
        throw new functions.https.HttpsError('invalid-argument', 'Reason is required for deductions');
    }
    const delta = operation === 'add' ? amount : -amount;
    const userRef = db.collection('users').doc(targetUserId);
    const receipt = db.collection('transactions').doc();
    return db.runTransaction(async (transaction) => {
        const user = await transaction.get(userRef);
        if (!user.exists)
            throw new functions.https.HttpsError('not-found', 'Target user not found');
        const previousBalance = user.data()?.credits ?? 0;
        const newBalance = previousBalance + delta;
        if (!Number.isSafeInteger(previousBalance) || !Number.isSafeInteger(newBalance) || newBalance < 0) {
            throw new functions.https.HttpsError('failed-precondition', 'Invalid or insufficient credit balance');
        }
        const now = admin.firestore.FieldValue.serverTimestamp();
        transaction.update(userRef, { credits: newBalance, updatedAt: now });
        transaction.set(receipt, {
            userId: targetUserId,
            type: operation === 'add' ? 'bonus' : 'adjustment',
            amount: delta,
            jobId: null,
            createdAt: now,
            adminId,
            reason: reason?.trim() || 'Admin credit addition',
        });
        return { previousBalance, newBalance };
    });
}
/**
 * Cloud Function: addCredits
 *
 * Admin-only function to add credits to a user's account.
 *
 * Usage:
 * - Call from Firebase Console or via httpsCallable
 * - Requires admin authentication
 */
exports.addCredits = functions
    .region('asia-east1')
    .https.onCall(async (data, context) => {
    // Check authentication
    if (!context.auth) {
        throw new functions.https.HttpsError('unauthenticated', 'Must be logged in');
    }
    // Check admin permission
    if (!(await isAdmin(context))) {
        throw new functions.https.HttpsError('permission-denied', 'Admin access required');
    }
    const balance = await adjustCredits(data, context.auth.uid, 'add');
    functions.logger.info('Admin credit adjustment', {
        adminId: context.auth.uid, targetUserId: data.targetUserId, operation: 'add', amount: data.amount, ...balance,
    });
    return {
        success: true,
        targetUserId: data.targetUserId,
        creditsAdded: data.amount,
        newBalance: balance.newBalance,
    };
});
/**
 * Cloud Function: updateUserTier
 *
 * Admin-only function to update a user's membership tier.
 * Supports upgrading to Premium or downgrading to Free.
 *
 * When upgrading to Premium:
 * - Sets tier to 'premium'
 * - Records subscription.startedAt and paymentProvider: 'manual'
 *
 * When downgrading to Free:
 * - Sets tier to 'free'
 * - Clears subscription metadata
 */
exports.updateUserTier = functions
    .region('asia-east1')
    .https.onCall(async (data, context) => {
    // Check authentication
    if (!context.auth) {
        throw new functions.https.HttpsError('unauthenticated', 'Must be logged in');
    }
    // Check admin permission
    if (!(await isAdmin(context))) {
        throw new functions.https.HttpsError('permission-denied', 'Admin access required');
    }
    const { targetUserId, tier, reason } = data;
    // Validate input
    if (!targetUserId) {
        throw new functions.https.HttpsError('invalid-argument', 'Target user ID is required');
    }
    if (!tier || !['free', 'premium'].includes(tier)) {
        throw new functions.https.HttpsError('invalid-argument', 'Tier must be "free" or "premium"');
    }
    // Check target user exists
    const userRef = db.collection('users').doc(targetUserId);
    const userDoc = await userRef.get();
    if (!userDoc.exists) {
        throw new functions.https.HttpsError('not-found', 'Target user not found');
    }
    const previousTier = userDoc.data()?.tier || 'free';
    // No change needed
    if (previousTier === tier) {
        return {
            success: true,
            targetUserId,
            tier,
            message: 'User already has this tier',
        };
    }
    // Update user tier
    const updateData = {
        tier,
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
    };
    // Add subscription metadata when upgrading to premium
    if (tier === 'premium') {
        updateData['subscription'] = {
            startedAt: admin.firestore.FieldValue.serverTimestamp(),
            paymentProvider: 'manual',
        };
    }
    else {
        // Clear subscription when downgrading to free
        updateData['subscription'] = admin.firestore.FieldValue.delete();
    }
    await userRef.update(updateData);
    functions.logger.info('Admin updated user tier', {
        adminId: context.auth.uid,
        targetUserId,
        previousTier,
        newTier: tier,
        reason: reason || 'Admin tier change',
    });
    return {
        success: true,
        targetUserId,
        previousTier,
        newTier: tier,
    };
});
/**
 * Cloud Function: checkRodinBalance
 *
 * Admin-only function to check remaining Rodin API credits.
 * Useful for monitoring API usage on the admin dashboard.
 *
 * See: https://developer.hyper3d.ai/api-specification/check_balance
 */
exports.checkRodinBalance = functions
    .region('asia-east1')
    .https.onCall(async (_data, context) => {
    // Check authentication
    if (!context.auth) {
        throw new functions.https.HttpsError('unauthenticated', 'Must be logged in');
    }
    // Check admin permission
    if (!(await isAdmin(context))) {
        throw new functions.https.HttpsError('permission-denied', 'Admin access required');
    }
    try {
        const rodinClient = (0, client_1.createRodinClient)();
        const balance = await rodinClient.checkBalance();
        functions.logger.info('Admin checked Rodin balance', {
            adminId: context.auth.uid,
            balance,
        });
        return {
            success: true,
            balance,
            checkedAt: new Date().toISOString(),
        };
    }
    catch (error) {
        functions.logger.error('Failed to check Rodin balance', { error });
        throw new functions.https.HttpsError('internal', 'Failed to check Rodin API balance');
    }
});
/**
 * Cloud Function: getAdminStats
 *
 * Admin-only function to get system-wide statistics.
 */
exports.getAdminStats = functions
    .region('asia-east1')
    .https.onCall(async (_data, context) => {
    // Check authentication
    if (!context.auth) {
        throw new functions.https.HttpsError('unauthenticated', 'Must be logged in');
    }
    // Check admin permission
    if (!(await isAdmin(context))) {
        throw new functions.https.HttpsError('permission-denied', 'Admin access required');
    }
    try {
        // Get user count
        const usersSnapshot = await db.collection('users').count().get();
        const totalUsers = usersSnapshot.data().count;
        // Get job counts by status
        const jobsSnapshot = await db.collection('jobs').get();
        const jobStats = {
            total: 0,
            pending: 0,
            processing: 0,
            completed: 0,
            failed: 0,
        };
        jobsSnapshot.forEach((doc) => {
            const status = doc.data().status;
            jobStats.total++;
            if (status in jobStats) {
                jobStats[status]++;
            }
        });
        // Get total credits distributed
        const transactionsSnapshot = await db
            .collection('transactions')
            .where('type', '==', 'bonus')
            .get();
        let totalCreditsDistributed = 0;
        transactionsSnapshot.forEach((doc) => {
            totalCreditsDistributed += doc.data().amount || 0;
        });
        functions.logger.info('Admin fetched stats', {
            adminId: context.auth.uid,
        });
        return {
            success: true,
            stats: {
                totalUsers,
                jobs: jobStats,
                totalCreditsDistributed,
            },
            fetchedAt: new Date().toISOString(),
        };
    }
    catch (error) {
        functions.logger.error('Failed to fetch admin stats', { error });
        throw new functions.https.HttpsError('internal', 'Failed to fetch admin statistics');
    }
});
/**
 * Cloud Function: listUsers
 *
 * Admin-only function to list all users with their credits and stats.
 */
exports.listUsers = functions
    .region('asia-east1')
    .https.onCall(async (data, context) => {
    // Check authentication
    if (!context.auth) {
        throw new functions.https.HttpsError('unauthenticated', 'Must be logged in');
    }
    // Check admin permission
    if (!(await isAdmin(context))) {
        throw new functions.https.HttpsError('permission-denied', 'Admin access required');
    }
    const limit = parsePaginationValue(data?.limit, 50, 1, 100, 'limit');
    const offset = parsePaginationValue(data?.offset, 0, 0, 1000, 'offset');
    try {
        const usersSnapshot = await db
            .collection('users')
            .orderBy('createdAt', 'desc')
            .limit(limit)
            .offset(offset)
            .get();
        const users = usersSnapshot.docs.map((doc) => {
            const userData = doc.data();
            return {
                uid: doc.id,
                email: userData.email,
                displayName: userData.displayName,
                photoURL: userData.photoURL,
                credits: userData.credits,
                totalGenerated: userData.totalGenerated,
                role: userData.role || 'user',
                tier: userData.tier || 'free',
                createdAt: userData.createdAt?.toDate?.()?.toISOString() || null,
            };
        });
        // Get total count
        const countSnapshot = await db.collection('users').count().get();
        const totalCount = countSnapshot.data().count;
        return {
            success: true,
            users,
            pagination: {
                total: totalCount,
                limit,
                offset,
                hasMore: offset + users.length < totalCount,
            },
        };
    }
    catch (error) {
        functions.logger.error('Failed to list users', { error });
        throw new functions.https.HttpsError('internal', 'Failed to list users');
    }
});
const VALID_PIPELINE_STATUSES = new Set([
    'draft',
    'batch-queued',
    'batch-processing',
    'generating-images',
    'images-ready',
    'generating-mesh',
    'mesh-ready',
    'generating-texture',
    'completed',
    'failed',
]);
async function refreshStoredAdminUrl(url, storagePath) {
    if (typeof url !== 'string')
        return null;
    if (typeof storagePath !== 'string' || !storagePath)
        return url;
    try {
        return await (0, storage_1.getSignedUrlForReference)(storagePath, url);
    }
    catch (error) {
        functions.logger.warn('Could not refresh an admin storage URL', {
            storagePath,
            error: error instanceof Error ? error.message : 'Unknown error',
        });
        return url;
    }
}
async function refreshStoredAdminImages(images) {
    if (!images || typeof images !== 'object')
        return {};
    const entries = await Promise.all(Object.entries(images).map(async ([key, image]) => [
        key,
        {
            ...image,
            url: await refreshStoredAdminUrl(image?.url, image?.storagePath),
        },
    ]));
    return Object.fromEntries(entries);
}
/**
 * Cloud Function: listAllPipelines
 *
 * Admin-only function to list all pipelines across all users.
 * Supports filtering by status and userId.
 */
exports.listAllPipelines = functions
    .region('asia-east1')
    .https.onCall(async (data, context) => {
    // Check authentication
    if (!context.auth) {
        throw new functions.https.HttpsError('unauthenticated', 'Must be logged in');
    }
    // Check admin permission
    if (!(await isAdmin(context))) {
        throw new functions.https.HttpsError('permission-denied', 'Admin access required');
    }
    const limit = parsePaginationValue(data?.limit, 20, 1, 50, 'limit');
    const offset = parsePaginationValue(data?.offset, 0, 0, 1000, 'offset');
    const { status, userId } = data || {};
    if (status && !VALID_PIPELINE_STATUSES.has(status)) {
        throw new functions.https.HttpsError('invalid-argument', 'Invalid pipeline status');
    }
    if (userId !== undefined &&
        (typeof userId !== 'string' || !userId || userId.length > 128 || userId.includes('/'))) {
        throw new functions.https.HttpsError('invalid-argument', 'Invalid user ID');
    }
    try {
        // Build query with optional filters
        let query = db.collection('pipelines');
        if (status) {
            query = query.where('status', '==', status);
        }
        if (userId) {
            query = query.where('userId', '==', userId);
        }
        query = query.orderBy('createdAt', 'desc').limit(limit).offset(offset);
        const pipelinesSnapshot = await query.get();
        // Get user info for each pipeline
        const userIds = [...new Set(pipelinesSnapshot.docs.map((doc) => doc.data().userId))];
        const userDocs = await Promise.all(userIds.map((uid) => db.collection('users').doc(uid).get()));
        const userMap = new Map(userDocs.filter((doc) => doc.exists).map((doc) => [doc.id, doc.data()]));
        const pipelines = await Promise.all(pipelinesSnapshot.docs.map(async (doc) => {
            const pipelineData = doc.data();
            const userData = userMap.get(pipelineData.userId);
            const inputImages = await Promise.all((pipelineData.inputImages || []).map(async (image) => ({
                ...image,
                url: await refreshStoredAdminUrl(image.url, image.storagePath),
            })));
            const meshImages = await refreshStoredAdminImages(pipelineData.meshImages);
            const adminPreview = pipelineData.adminPreview
                ? {
                    ...pipelineData.adminPreview,
                    meshImages: await refreshStoredAdminImages(pipelineData.adminPreview.meshImages),
                    meshUrl: await refreshStoredAdminUrl(pipelineData.adminPreview.meshUrl, pipelineData.adminPreview.meshStoragePath),
                    texturedModelUrl: await refreshStoredAdminUrl(pipelineData.adminPreview.texturedModelUrl, pipelineData.adminPreview.texturedModelStoragePath),
                }
                : null;
            return {
                id: doc.id,
                userId: pipelineData.userId,
                userDisplayName: userData?.displayName || 'Unknown',
                userEmail: userData?.email || 'Unknown',
                userPhotoURL: userData?.photoURL || null,
                status: pipelineData.status,
                processingMode: pipelineData.processingMode,
                generationMode: pipelineData.generationMode,
                inputImages,
                meshImages,
                meshUrl: await refreshStoredAdminUrl(pipelineData.meshUrl, pipelineData.meshStoragePath),
                meshStoragePath: pipelineData.meshStoragePath || null,
                texturedModelUrl: await refreshStoredAdminUrl(pipelineData.texturedModelUrl, pipelineData.texturedModelStoragePath),
                texturedModelStoragePath: pipelineData.texturedModelStoragePath || null,
                creditsCharged: pipelineData.creditsCharged || { mesh: 0, texture: 0 },
                settings: pipelineData.settings || {},
                userDescription: pipelineData.userDescription || null,
                error: pipelineData.error || null,
                adminPreview,
                adminActions: pipelineData.adminActions || [],
                createdAt: pipelineData.createdAt?.toDate?.()?.toISOString() || null,
                updatedAt: pipelineData.updatedAt?.toDate?.()?.toISOString() || null,
                completedAt: pipelineData.completedAt?.toDate?.()?.toISOString() || null,
            };
        }));
        // Get total count (with filters if applied)
        let countQuery = db.collection('pipelines');
        if (status) {
            countQuery = countQuery.where('status', '==', status);
        }
        if (userId) {
            countQuery = countQuery.where('userId', '==', userId);
        }
        const countSnapshot = await countQuery.count().get();
        const totalCount = countSnapshot.data().count;
        functions.logger.info('Admin listed pipelines', {
            adminId: context.auth.uid,
            filters: { status, userId },
            resultCount: pipelines.length,
        });
        return {
            success: true,
            pipelines,
            pagination: {
                total: totalCount,
                limit,
                offset,
                hasMore: offset + pipelines.length < totalCount,
            },
        };
    }
    catch (error) {
        functions.logger.error('Failed to list pipelines', { error });
        throw new functions.https.HttpsError('internal', 'Failed to list pipelines');
    }
});
/**
 * Cloud Function: deductCredits
 *
 * Admin-only function to deduct credits from a user's account.
 * Requires a reason for audit trail purposes.
 */
exports.deductCredits = functions
    .region('asia-east1')
    .https.onCall(async (data, context) => {
    // Check authentication
    if (!context.auth) {
        throw new functions.https.HttpsError('unauthenticated', 'Must be logged in');
    }
    // Check admin permission
    if (!(await isAdmin(context))) {
        throw new functions.https.HttpsError('permission-denied', 'Admin access required');
    }
    const balance = await adjustCredits(data, context.auth.uid, 'deduct');
    functions.logger.info('Admin credit adjustment', {
        adminId: context.auth.uid, targetUserId: data.targetUserId, operation: 'deduct', amount: data.amount, ...balance,
    });
    return {
        success: true,
        targetUserId: data.targetUserId,
        creditsDeducted: data.amount,
        ...balance,
    };
});
/**
 * Cloud Function: getUserTransactions
 *
 * Admin-only function to get transaction history for a specific user.
 */
exports.getUserTransactions = functions
    .region('asia-east1')
    .https.onCall(async (data, context) => {
    // Check authentication
    if (!context.auth) {
        throw new functions.https.HttpsError('unauthenticated', 'Must be logged in');
    }
    // Check admin permission
    if (!(await isAdmin(context))) {
        throw new functions.https.HttpsError('permission-denied', 'Admin access required');
    }
    const targetUserId = data?.targetUserId;
    const limit = parsePaginationValue(data?.limit, 50, 1, 100, 'limit');
    const offset = parsePaginationValue(data?.offset, 0, 0, 1000, 'offset');
    if (!targetUserId) {
        throw new functions.https.HttpsError('invalid-argument', 'Target user ID is required');
    }
    try {
        // Verify user exists
        const userDoc = await db.collection('users').doc(targetUserId).get();
        if (!userDoc.exists) {
            throw new functions.https.HttpsError('not-found', 'Target user not found');
        }
        // Query transactions for user
        const transactionsSnapshot = await db
            .collection('transactions')
            .where('userId', '==', targetUserId)
            .orderBy('createdAt', 'desc')
            .limit(limit)
            .offset(offset)
            .get();
        const transactions = transactionsSnapshot.docs.map((doc) => {
            const txData = doc.data();
            return {
                id: doc.id,
                userId: txData.userId,
                type: txData.type,
                amount: txData.amount,
                jobId: txData.jobId || null,
                sessionId: txData.sessionId || null,
                pipelineId: txData.pipelineId || null,
                reason: txData.reason || null,
                adminId: txData.adminId || null,
                createdAt: txData.createdAt?.toDate?.()?.toISOString() || null,
            };
        });
        // Get total count for this user
        const countSnapshot = await db
            .collection('transactions')
            .where('userId', '==', targetUserId)
            .count()
            .get();
        const totalCount = countSnapshot.data().count;
        functions.logger.info('Admin fetched user transactions', {
            adminId: context.auth.uid,
            targetUserId,
            resultCount: transactions.length,
        });
        return {
            success: true,
            transactions,
            pagination: {
                total: totalCount,
                limit,
                offset,
                hasMore: offset + transactions.length < totalCount,
            },
        };
    }
    catch (error) {
        if (error instanceof functions.https.HttpsError) {
            throw error;
        }
        functions.logger.error('Failed to get user transactions', { error });
        throw new functions.https.HttpsError('internal', 'Failed to get user transactions');
    }
});
// ============================================
// Provider Balance Functions
// ============================================
/**
 * Cloud Function: checkAllProviderBalances
 *
 * Admin-only function to check all provider balances at once.
 * More efficient than calling each balance check individually.
 *
 * Returns:
 * - rodin: number (balance)
 * - meshy: number (credits)
 * - tripo: { balance: number, frozen: number }
 * - hunyuan: 'free-tier' (no API available)
 */
exports.checkAllProviderBalances = functions
    .region('asia-east1')
    .https.onCall(async (_data, context) => {
    // Check authentication
    if (!context.auth) {
        throw new functions.https.HttpsError('unauthenticated', 'Must be logged in');
    }
    // Check admin permission
    if (!(await isAdmin(context))) {
        throw new functions.https.HttpsError('permission-denied', 'Admin access required');
    }
    const results = {
        rodin: { balance: null },
        meshy: { balance: null },
        tripo: { balance: null, frozen: null },
        hunyuan: { status: 'free-tier' },
    };
    // Check Rodin balance
    try {
        const rodinClient = (0, client_1.createRodinClient)();
        results.rodin.balance = await rodinClient.checkBalance();
    }
    catch (error) {
        results.rodin.error = 'Failed to check balance';
        functions.logger.error('Failed to check Rodin balance', { error });
    }
    // Check Meshy balance
    try {
        const meshyKey = process.env.MESHY_API_KEY;
        if (meshyKey) {
            const meshyProvider = new client_2.MeshyProvider(meshyKey);
            results.meshy.balance = await meshyProvider.checkBalance();
        }
        else {
            results.meshy.error = 'API key not configured';
        }
    }
    catch (error) {
        results.meshy.error = 'Failed to check balance';
        functions.logger.error('Failed to check Meshy balance', { error });
    }
    // Check Tripo balance
    try {
        const tripoKey = process.env.TRIPO_API_KEY;
        if (tripoKey) {
            const tripoProvider = new client_3.TripoProvider(tripoKey);
            const tripoBalance = await tripoProvider.checkBalanceWithFrozen();
            results.tripo.balance = tripoBalance.balance;
            results.tripo.frozen = tripoBalance.frozen;
        }
        else {
            results.tripo.error = 'API key not configured';
        }
    }
    catch (error) {
        results.tripo.error = 'Failed to check balance';
        functions.logger.error('Failed to check Tripo balance', { error });
    }
    functions.logger.info('Admin checked all provider balances', {
        adminId: context.auth.uid,
        rodin: results.rodin.balance,
        meshy: results.meshy.balance,
        tripo: results.tripo.balance,
    });
    return {
        success: true,
        balances: results,
        checkedAt: new Date().toISOString(),
    };
});
// ============================================
// Admin Pipeline Regeneration Functions
// ============================================
/**
 * Helper: Get admin email for audit trail
 */
async function getAdminEmail(adminId) {
    const adminDoc = await db.collection('users').doc(adminId).get();
    return adminDoc.data()?.email || 'unknown';
}
function recordAction(action) {
    return admin.firestore.FieldValue.arrayUnion({ ...action, timestamp: admin.firestore.Timestamp.now() });
}
const PREVIEW_ANGLES = ['front', 'back', 'left', 'right'];
function previewPipelineRef(id) {
    if (typeof id !== 'string' || !/^[A-Za-z0-9_-]{1,128}$/.test(id)) {
        throw new functions.https.HttpsError('invalid-argument', 'Invalid pipeline ID');
    }
    return db.collection('pipelines').doc(id);
}
function requireReplaceableMesh(pipeline) {
    // The viewer prefers a separate textured output. Replacing just its base
    // mesh would leave the user looking at the old model.
    if (pipeline.texturedModelUrl || pipeline.texturedModelStoragePath) {
        throw new functions.https.HttpsError('failed-precondition', 'Cannot replace a mesh with a separate textured output');
    }
}
// Prevent two admin tabs from starting overlapping paid preview calls.
// A crashed request expires after the longest callable timeout (180s).
async function claimPreview(ref, angle) {
    const token = db.collection('_claimTokens').doc().id;
    const pipeline = await db.runTransaction(async (transaction) => {
        const snapshot = await transaction.get(ref);
        const current = snapshot.data();
        if (!current)
            throw new functions.https.HttpsError('not-found', 'Pipeline not found');
        const preview = current.adminPreview;
        if (current.status.startsWith('generating-') || current.status.startsWith('batch-') ||
            (current.regenerationClaim && current.regenerationClaim.expiresAt.toMillis() > Date.now()) ||
            (current.adminPreviewClaim && current.adminPreviewClaim.expiresAt.toMillis() > Date.now()) ||
            preview?.taskStatus === 'pending' || preview?.taskStatus === 'processing') {
            throw new functions.https.HttpsError('failed-precondition', 'Generation already in progress');
        }
        if (angle ? preview?.meshImages?.[angle] : preview?.meshUrl && preview.taskStatus !== 'failed') {
            throw new functions.https.HttpsError('failed-precondition', 'Review the existing preview first');
        }
        if (!angle)
            requireReplaceableMesh(current);
        if (!angle && PREVIEW_ANGLES.some((dir) => !current.meshImages?.[dir]?.url)) {
            throw new functions.https.HttpsError('failed-precondition', 'Pipeline images not ready');
        }
        transaction.update(ref, {
            adminPreviewClaim: { token, expiresAt: admin.firestore.Timestamp.fromMillis(Date.now() + 200_000) },
        });
        return current;
    });
    async function finish(updates) {
        await db.runTransaction(async (transaction) => {
            const current = await transaction.get(ref);
            if (current.data()?.adminPreviewClaim?.token !== token) {
                if (updates)
                    throw new functions.https.HttpsError('aborted', 'Preview claim expired');
                return;
            }
            transaction.update(ref, { ...updates, adminPreviewClaim: admin.firestore.FieldValue.delete() });
        });
    }
    return { token, pipeline, finish };
}
function checkPreviewPath(preview, { targetField, angle, expectedStoragePath }) {
    const path = targetField === 'meshImages'
        ? preview?.meshImages?.[angle]?.storagePath
        : preview?.meshStoragePath;
    if (expectedStoragePath !== undefined && (!expectedStoragePath || expectedStoragePath !== path)) {
        throw new functions.https.HttpsError('aborted', 'Preview changed. Review the current version before continuing.');
    }
}
/**
 * Cloud Function: adminRegeneratePipelineImage
 *
 * Admin-only function to regenerate a pipeline image without credit deduction.
 * Stores result in adminPreview for confirmation before overwriting.
 */
exports.adminRegeneratePipelineImage = functions
    .region('asia-east1')
    .runWith({
    timeoutSeconds: 120,
    memory: '512MB',
    secrets: ['GEMINI_API_KEY'],
})
    .https.onCall(async (data, context) => {
    if (!context.auth) {
        throw new functions.https.HttpsError('unauthenticated', 'Must be logged in');
    }
    if (!(await isAdmin(context))) {
        throw new functions.https.HttpsError('permission-denied', 'Admin access required');
    }
    const adminId = context.auth.uid;
    const adminEmail = await getAdminEmail(adminId);
    const { pipelineId, viewType, angle, hint } = data;
    // Validate viewType and angle - only mesh views can be regenerated
    if (viewType !== 'mesh') {
        throw new functions.https.HttpsError('invalid-argument', 'Only mesh views can be regenerated');
    }
    if (!PREVIEW_ANGLES.includes(angle)) {
        throw new functions.https.HttpsError('invalid-argument', 'Invalid mesh angle');
    }
    if (hint !== undefined && (typeof hint !== 'string' || hint.length > 100)) {
        throw new functions.https.HttpsError('invalid-argument', 'Regeneration hint must be a string of at most 100 characters');
    }
    const pipelineRef = previewPipelineRef(pipelineId);
    const { pipeline, token: previewId, finish } = await claimPreview(pipelineRef, angle);
    try {
        // Download reference image
        const referenceImageUrl = pipeline.inputImages[0].url;
        const { base64, mimeType } = await (0, storage_validation_1.downloadValidatedImageAsBase64)(referenceImageUrl, pipeline.userId, ['uploads']);
        // Generate view using pipeline's settings
        const generator = (0, multi_view_generator_1.createMultiViewGenerator)(pipeline.generationMode || mode_configs_1.DEFAULT_MODE, pipeline.userDescription, pipeline.imageAnalysis, pipeline.settings?.geminiModel, pipeline.settings?.selectedStyle, { colorCount: pipeline.settings?.colorCount });
        const now = admin.firestore.FieldValue.serverTimestamp();
        const previousUrl = pipeline.meshImages[angle]?.url;
        const view = await generator.generateMeshView(base64, mimeType, angle, hint);
        const ext = getExtensionFromMimeType(view.mimeType);
        // Confirmed views keep pointing at their original object. Never overwrite it with a new preview.
        const storagePath = `pipelines/${pipeline.userId}/${pipelineId}/preview/${previewId}/mesh_${angle}.${ext}`;
        const url = await uploadImageToStorage(view.imageBase64, view.mimeType, storagePath);
        const processedImage = {
            url,
            storagePath,
            source: 'gemini',
            generatedAt: now,
        };
        if (view.colorPalette?.length) {
            processedImage.colorPalette = view.colorPalette;
        }
        await finish({
            [`adminPreview.meshImages.${angle}`]: processedImage,
            'adminPreview.createdAt': now,
            'adminPreview.createdBy': adminId,
            updatedAt: now,
            adminActions: recordAction({
                adminId, adminEmail, actionType: 'regenerate-image',
                targetField: `${viewType}Images.${angle}`,
                previousValue: previousUrl || null,
            }),
        });
        functions.logger.info('Admin regenerated pipeline image to preview', {
            adminId,
            pipelineId,
            viewType,
            angle,
            userId: pipeline.userId,
        });
        return {
            success: true,
            viewType,
            angle,
            previewImage: processedImage,
        };
    }
    catch (error) {
        await finish();
        if (error instanceof functions.https.HttpsError)
            throw error;
        const errorMessage = error instanceof Error ? error.message : 'Unknown error';
        functions.logger.error('Admin image regeneration failed', { pipelineId, viewType, angle, error: errorMessage });
        throw new functions.https.HttpsError('internal', `Regeneration failed: ${errorMessage}`);
    }
});
/**
 * Cloud Function: adminStartPipelineMesh
 *
 * Admin-only function to regenerate mesh with optional provider change.
 * No credit deduction. Stores result in adminPreview.
 */
exports.adminStartPipelineMesh = functions
    .region('asia-east1')
    .runWith({
    timeoutSeconds: 180,
    memory: '1GB',
})
    .https.onCall(async (data, context) => {
    if (!context.auth) {
        throw new functions.https.HttpsError('unauthenticated', 'Must be logged in');
    }
    if (!(await isAdmin(context))) {
        throw new functions.https.HttpsError('permission-denied', 'Admin access required');
    }
    const adminId = context.auth.uid;
    const adminEmail = await getAdminEmail(adminId);
    const { pipelineId, provider: requestedProvider, providerOptions } = data;
    const pipelineRef = previewPipelineRef(pipelineId);
    const { pipeline, finish } = await claimPreview(pipelineRef);
    try {
        // Collect mesh image URLs
        const imageUrls = await Promise.all(PREVIEW_ANGLES.map(async (angle) => {
            const imageUrl = pipeline.meshImages[angle]?.url;
            if (!imageUrl)
                return null;
            const reference = (0, storage_validation_1.assertUserStorageReference)(imageUrl, pipeline.userId, ['pipelines']);
            return (0, storage_1.getSignedUrlForReference)(reference.storagePath, imageUrl);
        }));
        if (imageUrls.some((url) => !url)) {
            throw new functions.https.HttpsError('failed-precondition', 'Not all mesh images available');
        }
        const validatedImageUrls = imageUrls.filter((url) => Boolean(url));
        // Get provider
        const providerType = requestedProvider || pipeline.settings?.provider || 'meshy';
        const provider = factory_1.ProviderFactory.getProvider(providerType);
        // Start mesh generation (no credits deducted) - provider-specific handling
        let result;
        if (providerType === 'tripo') {
            const tripoProvider = provider;
            result = await tripoProvider.generateFromUrls(validatedImageUrls, {
                quality: pipeline.settings?.quality || 'standard',
                format: pipeline.settings?.format || 'glb',
                enableTexture: true,
                enablePBR: true,
            });
        }
        else if (providerType === 'meshy') {
            const meshyProvider = provider;
            result = await meshyProvider.generateMeshOnlyFromUrls(validatedImageUrls, {
                quality: pipeline.settings?.quality || 'standard',
                format: pipeline.settings?.format || 'glb',
                precision: pipeline.settings?.meshPrecision || 'standard',
            });
        }
        else if (providerType === 'hunyuan') {
            const hunyuanProvider = provider;
            result = await hunyuanProvider.generateFromUrls(validatedImageUrls, {
                quality: pipeline.settings?.quality || 'standard',
                format: pipeline.settings?.format || 'glb',
                enablePBR: false,
                providerOptions: providerOptions?.faceCount ? {
                    hunyuan: { faceCount: providerOptions.faceCount },
                } : undefined,
            });
        }
        else {
            // Fallback: download images and use generateFromMultipleImages
            const imageBuffers = [];
            for (const url of validatedImageUrls) {
                const image = await (0, storage_validation_1.downloadValidatedImageAsBase64)(url, pipeline.userId, ['pipelines']);
                imageBuffers.push(Buffer.from(image.base64, 'base64'));
            }
            result = await provider.generateFromMultipleImages(imageBuffers, {
                quality: pipeline.settings?.quality || 'standard',
                format: pipeline.settings?.format || 'glb',
                enableTexture: true,
                enablePBR: true,
            });
        }
        const now = admin.firestore.FieldValue.serverTimestamp();
        await finish({
            'adminPreview.provider': providerType,
            'adminPreview.taskId': result.taskId,
            'adminPreview.taskStatus': 'pending',
            'adminPreview.meshUrl': admin.firestore.FieldValue.delete(),
            'adminPreview.meshStoragePath': admin.firestore.FieldValue.delete(),
            'adminPreview.meshDownloadFiles': admin.firestore.FieldValue.delete(),
            'adminPreview.createdAt': now,
            'adminPreview.createdBy': adminId,
            updatedAt: now,
            adminActions: recordAction({
                adminId, adminEmail,
                actionType: pipeline.settings?.provider !== providerType ? 'change-provider' : 'regenerate-mesh',
                targetField: 'mesh', provider: providerType, previousValue: pipeline.meshUrl || null,
            }),
        });
        functions.logger.info('Admin started mesh regeneration', {
            adminId,
            pipelineId,
            provider: providerType,
            taskId: result.taskId,
            userId: pipeline.userId,
        });
        return {
            success: true,
            taskId: result.taskId,
            provider: providerType,
        };
    }
    catch (error) {
        await finish();
        if (error instanceof functions.https.HttpsError)
            throw error;
        const errorMessage = error instanceof Error ? error.message : 'Unknown error';
        functions.logger.error('Admin mesh regeneration failed', { pipelineId, error: errorMessage });
        throw new functions.https.HttpsError('internal', `Mesh regeneration failed: ${errorMessage}`);
    }
});
/**
 * Cloud Function: adminCheckPreviewStatus
 *
 * Admin-only function to check status of mesh/texture regeneration in preview.
 */
exports.adminCheckPreviewStatus = functions
    .region('asia-east1')
    .runWith({
    timeoutSeconds: 60,
    memory: '512MB',
})
    .https.onCall(async (data, context) => {
    if (!context.auth) {
        throw new functions.https.HttpsError('unauthenticated', 'Must be logged in');
    }
    if (!(await isAdmin(context))) {
        throw new functions.https.HttpsError('permission-denied', 'Admin access required');
    }
    const { pipelineId } = data;
    const pipelineRef = previewPipelineRef(pipelineId);
    const pipelineDoc = await pipelineRef.get();
    if (!pipelineDoc.exists) {
        throw new functions.https.HttpsError('not-found', 'Pipeline not found');
    }
    const pipeline = pipelineDoc.data();
    const preview = pipeline.adminPreview;
    if (!preview?.taskId || !preview?.provider) {
        const refreshedPreview = preview
            ? {
                ...preview,
                meshUrl: await refreshStoredAdminUrl(preview.meshUrl, preview.meshStoragePath),
                texturedModelUrl: await refreshStoredAdminUrl(preview.texturedModelUrl, preview.texturedModelStoragePath),
            }
            : null;
        return {
            success: true,
            status: 'no-active-task',
            preview: refreshedPreview,
        };
    }
    if (preview.taskStatus === 'completed' || preview.taskStatus === 'failed') {
        return {
            success: true, status: preview.taskStatus,
            meshUrl: await refreshStoredAdminUrl(preview.meshUrl, preview.meshStoragePath),
            downloadFiles: preview.meshDownloadFiles || [],
        };
    }
    // Compare the task, not the whole document: unrelated edits or a second
    // poll must not cancel finalization or resurrect a discarded preview.
    const saveStatus = (updates) => db.runTransaction(async (transaction) => {
        const current = (await transaction.get(pipelineRef)).data()?.adminPreview;
        if (current?.taskId !== preview.taskId || current.provider !== preview.provider ||
            current.taskStatus === 'completed' || current.taskStatus === 'failed') {
            throw new functions.https.HttpsError('aborted', 'The preview changed. Refresh to see the current result.');
        }
        if (current.taskStatus !== updates['adminPreview.taskStatus'])
            transaction.update(pipelineRef, updates);
    });
    try {
        const providerInstance = factory_1.ProviderFactory.getProvider(preview.provider);
        const status = await providerInstance.checkStatus(preview.taskId);
        if (status.status === 'completed') {
            // Download model to preview storage
            const downloadUrls = await providerInstance.getDownloadUrls(preview.taskId);
            const glbFile = downloadUrls.files.find((f) => f.name.endsWith('.glb'));
            if (glbFile) {
                const modelBuffer = await providerInstance.downloadModel(glbFile.url);
                const previewId = db.collection('_claimTokens').doc().id;
                const storagePath = `pipelines/${pipeline.userId}/${pipelineId}/preview/${previewId}/model.glb`;
                const meshUrl = await (0, storage_1.uploadBuffer)(modelBuffer, storagePath, 'model/gltf-binary');
                try {
                    await saveStatus({
                        'adminPreview.meshUrl': meshUrl,
                        'adminPreview.meshStoragePath': storagePath,
                        'adminPreview.meshDownloadFiles': downloadUrls.files,
                        'adminPreview.taskStatus': 'completed',
                        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
                    });
                }
                catch (error) {
                    // Only our unique, definitely uncommitted upload is safe to remove.
                    if (error instanceof functions.https.HttpsError && error.code === 'aborted')
                        await (0, storage_1.deleteFile)(storagePath);
                    throw error;
                }
                return {
                    success: true,
                    status: 'completed',
                    meshUrl,
                    downloadFiles: downloadUrls.files,
                };
            }
            await saveStatus({
                'adminPreview.taskStatus': 'failed',
                updatedAt: admin.firestore.FieldValue.serverTimestamp(),
            });
            return { success: true, status: 'failed', error: 'Completed preview has no GLB file' };
        }
        else if (status.status === 'failed') {
            await saveStatus({
                'adminPreview.taskStatus': 'failed',
                updatedAt: admin.firestore.FieldValue.serverTimestamp(),
            });
            return {
                success: true,
                status: 'failed',
                error: status.error,
            };
        }
        if (preview.taskStatus !== 'processing') {
            await saveStatus({
                'adminPreview.taskStatus': 'processing',
                updatedAt: admin.firestore.FieldValue.serverTimestamp(),
            });
        }
        return {
            success: true,
            status: 'processing',
            progress: status.progress,
        };
    }
    catch (error) {
        if (error instanceof functions.https.HttpsError)
            throw error;
        const errorMessage = error instanceof Error ? error.message : 'Unknown error';
        functions.logger.error('Admin preview status check failed', { pipelineId, error: errorMessage });
        throw new functions.https.HttpsError('internal', `Status check failed: ${errorMessage}`);
    }
});
async function writeReviewedPreview(snapshot, updates) {
    try {
        await snapshot.ref.update(updates, { lastUpdateTime: snapshot.updateTime });
    }
    catch (error) {
        // gRPC FAILED_PRECONDITION: the project changed since the review read.
        if (error.code === 9) {
            throw new functions.https.HttpsError('aborted', 'The preview changed. Refresh to see the current result.');
        }
        throw error;
    }
}
/**
 * Cloud Function: adminConfirmPreview
 *
 * Admin-only function to confirm preview and overwrite production data.
 */
exports.adminConfirmPreview = functions
    .region('asia-east1')
    .runWith({
    timeoutSeconds: 60,
    memory: '256MB',
})
    .https.onCall(async (data, context) => {
    if (!context.auth) {
        throw new functions.https.HttpsError('unauthenticated', 'Must be logged in');
    }
    if (!(await isAdmin(context))) {
        throw new functions.https.HttpsError('permission-denied', 'Admin access required');
    }
    const adminId = context.auth.uid;
    const adminEmail = await getAdminEmail(adminId);
    const { pipelineId, targetField, angle } = data;
    const pipelineRef = previewPipelineRef(pipelineId);
    const pipelineDoc = await pipelineRef.get();
    if (!pipelineDoc.exists) {
        throw new functions.https.HttpsError('not-found', 'Pipeline not found');
    }
    const pipeline = pipelineDoc.data();
    const preview = pipeline.adminPreview;
    if (!preview) {
        throw new functions.https.HttpsError('failed-precondition', 'No preview to confirm');
    }
    if (pipeline.status.startsWith('generating-') || pipeline.status.startsWith('batch-') ||
        (pipeline.regenerationClaim && pipeline.regenerationClaim.expiresAt.toMillis() > Date.now()) ||
        (pipeline.adminPreviewClaim && pipeline.adminPreviewClaim.expiresAt.toMillis() > Date.now())) {
        throw new functions.https.HttpsError('failed-precondition', 'Wait for the current generation to finish');
    }
    checkPreviewPath(pipeline.adminPreview, data);
    const updates = {
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
    };
    let confirmedField = targetField;
    if (targetField === 'meshImages' && angle && PREVIEW_ANGLES.includes(angle)) {
        const previewImage = preview.meshImages?.[angle];
        if (!previewImage) {
            throw new functions.https.HttpsError('failed-precondition', `No preview for meshImages.${angle}`);
        }
        updates[`meshImages.${angle}`] = previewImage;
        updates[`adminPreview.meshImages.${angle}`] = admin.firestore.FieldValue.delete();
        confirmedField = `meshImages.${angle}`;
    }
    else if (targetField === 'mesh') {
        requireReplaceableMesh(pipeline);
        if (!preview.meshUrl || !preview.meshStoragePath || !preview.taskId || !preview.provider ||
            (preview.taskStatus && preview.taskStatus !== 'completed')) {
            throw new functions.https.HttpsError('failed-precondition', 'No mesh preview to confirm');
        }
        // Retexturing must use the accepted mesh, never the previous provider's task.
        const clear = admin.firestore.FieldValue.delete();
        updates.status = 'mesh-ready';
        updates.error = clear;
        updates.errorStep = clear;
        updates.completedAt = clear;
        updates.providerTaskId = preview.taskId;
        updates.meshyMeshTaskId = preview.provider === 'meshy' ? preview.taskId : clear;
        updates.meshyTextureTaskId = clear;
        updates.meshFormat = 'glb';
        updates['meshUrl'] = preview.meshUrl;
        updates['meshStoragePath'] = preview.meshStoragePath;
        updates['meshDownloadFiles'] = preview.meshDownloadFiles ?? [];
        updates['settings.provider'] = preview.provider;
        updates['settings.providerOptions'] = clear;
        // Clear mesh preview fields
        updates['adminPreview.meshUrl'] = admin.firestore.FieldValue.delete();
        updates['adminPreview.meshStoragePath'] = admin.firestore.FieldValue.delete();
        updates['adminPreview.meshDownloadFiles'] = admin.firestore.FieldValue.delete();
        updates['adminPreview.taskId'] = admin.firestore.FieldValue.delete();
        updates['adminPreview.taskStatus'] = admin.firestore.FieldValue.delete();
        updates['adminPreview.provider'] = admin.firestore.FieldValue.delete();
    }
    else {
        throw new functions.https.HttpsError('invalid-argument', 'Invalid preview selection');
    }
    updates.adminActions = recordAction({
        adminId, adminEmail, actionType: 'confirm-preview', targetField: confirmedField,
    });
    await writeReviewedPreview(pipelineDoc, updates);
    functions.logger.info('Admin confirmed preview', {
        adminId,
        pipelineId,
        targetField: confirmedField,
        userId: pipeline.userId,
    });
    return {
        success: true,
        confirmedField,
    };
});
/**
 * Cloud Function: adminRejectPreview
 *
 * Admin-only function to reject preview and discard changes.
 */
exports.adminRejectPreview = functions
    .region('asia-east1')
    .runWith({
    timeoutSeconds: 60,
    memory: '256MB',
})
    .https.onCall(async (data, context) => {
    if (!context.auth) {
        throw new functions.https.HttpsError('unauthenticated', 'Must be logged in');
    }
    if (!(await isAdmin(context))) {
        throw new functions.https.HttpsError('permission-denied', 'Admin access required');
    }
    const adminId = context.auth.uid;
    const adminEmail = await getAdminEmail(adminId);
    const { pipelineId, targetField, angle } = data;
    const pipelineRef = previewPipelineRef(pipelineId);
    const pipelineDoc = await pipelineRef.get();
    if (!pipelineDoc.exists) {
        throw new functions.https.HttpsError('not-found', 'Pipeline not found');
    }
    const pipeline = pipelineDoc.data();
    checkPreviewPath(pipeline.adminPreview, data);
    const updates = {
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
    };
    let rejectedField = targetField;
    if (targetField === 'all') {
        updates['adminPreview'] = admin.firestore.FieldValue.delete();
        rejectedField = 'all';
    }
    else if (targetField === 'meshImages' && angle && PREVIEW_ANGLES.includes(angle)) {
        updates[`adminPreview.meshImages.${angle}`] = admin.firestore.FieldValue.delete();
        rejectedField = `meshImages.${angle}`;
    }
    else if (targetField === 'mesh') {
        updates['adminPreview.meshUrl'] = admin.firestore.FieldValue.delete();
        updates['adminPreview.meshStoragePath'] = admin.firestore.FieldValue.delete();
        updates['adminPreview.meshDownloadFiles'] = admin.firestore.FieldValue.delete();
        updates['adminPreview.taskId'] = admin.firestore.FieldValue.delete();
        updates['adminPreview.taskStatus'] = admin.firestore.FieldValue.delete();
        updates['adminPreview.provider'] = admin.firestore.FieldValue.delete();
    }
    else {
        throw new functions.https.HttpsError('invalid-argument', 'Invalid preview selection');
    }
    updates.adminActions = recordAction({
        adminId, adminEmail, actionType: 'reject-preview', targetField: rejectedField,
    });
    await writeReviewedPreview(pipelineDoc, updates);
    functions.logger.info('Admin rejected preview', {
        adminId,
        pipelineId,
        targetField: rejectedField,
        userId: pipeline.userId,
    });
    return {
        success: true,
        rejectedField,
    };
});
//# sourceMappingURL=admin.js.map