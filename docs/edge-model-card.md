# Shape-centroid-v1 model card

## Purpose
Experimental browser-local inference and model training plumbing. Not a general vision model, OCR system or object detector.

## Data and training
300 procedurally generated 64×64 RGBA samples (100 per class), deterministic seed 42. Shapes: upright circle, square and triangle, varying location, scale, mild aspect ratio, foreground and background brightness. Each image yields a 256-dimensional normalized foreground mask. Training averages the feature vector per class. Model artifact contains three 256-dimensional centroids. No third-party or personal images used. No pretrained neural network.

## Evaluation
120 generated holdout samples, seed 2027, 40 per class. At artifact creation: 120/120 top-label matches, 0 abstentions. Per-class correct: {"circle":40,"square":40,"triangle":40}. The holdout uses the same generator and is not an independent real-world benchmark. Blank/dark inputs and ambiguous vectors have separate regression tests. Reproduce using `npm run test:edge` in apps/snap-ai-web.

## Limits
Foreground must be dark, roughly square bounding box, with light border. Model uses fixed distance and margin thresholds, not statistical confidence. It can incorrectly label unsupported photos or shapes. Browser resizing to 96×96 can distort aspect ratios; no general image semantics. No upload for this operation; no persistence. Avoid untrusted image files. No mobile-native inference, OCR, offline app shell or real device benchmarks yet.
