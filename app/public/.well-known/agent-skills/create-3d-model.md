---
name: dream-forge-create-3d-model
description: Guide a user through creating a textured 3D model from photos in Dream Forge.
---

# Dream Forge Create 3D Model

Use this skill when helping a user create a 3D model from a single photo with Dream Forge.

## Flow

1. Send the user to the localized create flow:
   - Traditional Chinese: `https://dreamforge-66998.web.app/zh-TW/generate/`
   - English: `https://dreamforge-66998.web.app/en/generate/`
2. To work locally, choose a photo, copy the generated prompt to Codex with that same photo, and import the square four-view sheet. The user provides their own Codex access.
3. Check identity and orientation, replace inconsistent views and download the ZIP before reloading. The ZIP contains concept images only.
4. For a separate paid generation project, use the localized `/generate/?mode=cloud` entry. Sign in, upload the photo and review the design. Confirm the credit cost before generating views and again before starting a mesh.
5. Preview and download completed models. Physical ordering and payment are not available.

## Notes

- User dashboards and generated assets are private to authenticated users.
- Protected actions require Firebase Authentication in the web app.
- For API metadata, start at `https://dreamforge-66998.web.app/.well-known/api-catalog`.
