export const angles = ['front', 'back', 'left', 'right'] as const;
export type Angle = typeof angles[number];
export type Views = Record<Angle, string>;
export const sampleViews: Views = {
  front: '/studio/pip-front.webp?v=puppy', back: '/studio/pip-back.webp?v=puppy',
  left: '/studio/pip-left.webp?v=puppy', right: '/studio/pip-right.webp?v=puppy',
};

export function designPrompt(details: string) {
  return [
    'Use the built-in image generation tool with my attached photo. Do not run an API script or generate a mesh.',
    'Create ONE square 2×2 turnaround sheet of one identical full-body collectible, one view centered within each equal quadrant, seamless pure white, no borders, text, dividers, props or floor. Use an orthographic camera. Leave 8% clear space on every side within each quadrant.',
    'Top left: straight front. Top right: straight back. Bottom left: profile facing screen left. Bottom right: opposite profile facing screen right.',
    'Design a premium matte vinyl miniature with soft rounded volumes and strong color blocking. Preserve identity, markings and distinctive accessories. Simplify thin and floating pieces into sturdy connected shapes. Keep the pose, scale, tail, clothing, colors and accessories identical in all views.',
    details.trim() && 'Specific features to keep: ' + details.trim(),
    'Return the square sheet as one PNG file, 1024–4096 pixels on each side with even dimensions. After generating, check view order and report any visible inconsistencies separately.',
  ].filter(Boolean).join('\n');
}

export function sheetSize(width: number, height: number) {
  if (width !== height || width % 2 || width < 1024 || width > 4096) return null;
  return width / 2;
}

export async function readImage(file: File, kind: 'photo' | 'sheet' | 'view') {
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 20 * 1024 ** 2) {
    throw new Error('invalid');
  }
  const bitmap = await createImageBitmap(file);
  try {
    const { width, height } = bitmap;
    if (kind === 'photo') return URL.createObjectURL(file);
    const size = kind === 'sheet' ? sheetSize(width, height) : sheetSize(width * 2, height * 2);
    if (!size) throw new Error(kind === 'sheet' ? 'sheetSize' : 'viewSize');
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('invalid');
    const images: Blob[] = [];
    for (let i = 0; i < (kind === 'sheet' ? 4 : 1); i++) {
      context.clearRect(0, 0, size, size);
      context.drawImage(bitmap, (i % 2) * size, Math.floor(i / 2) * size, size, size, 0, 0, size, size);
      images.push(await new Promise<Blob>((resolve, reject) =>
        canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('invalid')), 'image/png')
      ));
    }
    if (kind === 'view') return URL.createObjectURL(images[0]);
    return Object.fromEntries(angles.map((angle, i) => [angle, URL.createObjectURL(images[i])])) as Views;
  } finally {
    bitmap.close();
  }
}

export async function exportViews(views: Views, sample: boolean) {
  const { zipSync, strToU8 } = await import('fflate');
  const files: Record<string, Uint8Array> = {};
  const names: string[] = [];
  for (const angle of angles) {
    const response = await fetch(views[angle]);
    if (!response.ok) throw new Error('download');
    const name = angle + (sample ? '.webp' : '.png');
    names.push(name);
    files[name] = new Uint8Array(await response.arrayBuffer());
  }
  if (sample) {
    const credits = await fetch('/studio/credits.txt');
    if (!credits.ok) throw new Error('download');
    files['credits.txt'] = new Uint8Array(await credits.arrayBuffer());
  }
  files['manifest.json'] = strToU8(JSON.stringify({
    stage: 'concept', files: names, left: 'facing screen left', right: 'facing screen right',
    meshGenerated: false, printValidated: false,
  }, null, 2));
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([new Uint8Array(zipSync(files, { level: 0 }))], { type: 'application/zip' }));
  link.download = 'dreamforge-views.zip';
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(link.href), 30000);
}
