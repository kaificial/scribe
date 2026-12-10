# Scribe

Handwritten math to LaTeX.

https://github.com/user-attachments/assets/06939103-fb8b-466e-ad2b-72d9951fd048

Typing LaTeX by hand is slow, especially for the messy stuff: nested fractions, integrals with limits, a sum with three subscripts. Writing that same equation with a pen takes a few seconds. Scribe closes the gap. You draw the equation (or paste a photo or screenshot of your notes) and get LaTeX back, with a live preview you can edit before copying it for your homework, paper, etc.

The recognition can run entirely in your browser, so your handwriting never has to leave your machine. If you'd rather have speed, you can switch to the cloud and let Claude read it instead. 

## Using it

1. **Draw** on the board, or **upload / paste / drag in** an image. The board is a grid you can zoom (Ctrl + scroll, or the buttons in the corner) and pan (Space + drag, the Pan tool, or two fingers), so you have more room for long equations. Pen, eraser, undo and redo are all there.
2. **Pick where it runs**: *This device* or *Cloud*.
3. **Convert.** The result shows up rendered next to the raw LaTeX. Fix anything you like in the text box; the preview follows. Then copy it.

Past conversions are kept in a history list, stored in your browser only.

## The two modes

| | This device | Cloud |
|---|---|---|
| What reads it | A TrOCR model fine-tuned on handwritten math | Claude (Anthropic) |
| Where it runs | In a web worker, in your browser | A Vercel serverless function |
| Your image leaves your machine | No | Yes, over HTTPS |
| First run | Downloads the model once (~390 MB, then cached) | Nothing to download |
| Good at | Single quicl equations, quickly once loaded, fully offline after the download | Messier input, multi-line work, weird notation |

Local is the default. Before the first run in either mode, Scribe asks you to confirm, because one means a big download and the other means sending your image somewhere external.

## How it works

### Local recognition

The local model is [`tjoab/latex_finetuned`](https://huggingface.co/tjoab/latex_finetuned), Microsoft's TrOCR (a vision transformer encoder feeding a text decoder) fine-tuned on Google's [MathWriting](https://github.com/google-research/google-research/tree/master/mathwriting) dataset of 500k+ handwritten equations. Scribe uses the [ONNX export](https://huggingface.co/onnx-community/latex_finetuned-ONNX) at int8 precision.

That export doesn't include the combined decoder file that Transformers.js expects, so Scribe runs the two halves of the model itself with ONNX Runtime Web:

- **Transformers.js** handles the boring parts: resizing and normalising the image, and turning token ids back into text.
- **ONNX Runtime** runs the encoder once on the image, then the decoder over and over to produce the LaTeX token by token.
- **Beam search** (`src/services/decode.ts`) keeps the three most likely readings alive instead of committing to the single best token at each step. A loop guard stops the decoder if it starts repeating itself.
- It runs on the CPU with multiple threads. The site sends cross origin isolation headers (`vite.config.ts` and `vercel.json`) so the browser allows shared memory WebAssembly threads. Without those headers it still works, just around 4x slower. In my personal testing this beat the WebGPU backend for this particular model: the 4 bit GPU build produced slop, and the int8 build on WebGPU was a lot slower than multithreaded CPU.
- The model files are cached with the Cache API after the first download, so later visits start in a second or 2.

### Cleaning up the output

The model writes LaTeX the way its training labels do, which isn't always how you normally would. For example, function names come out without their backslash: `lim_{x\rightarrow0}sin(x)`. `src/services/tidyLatex.ts` turns that into `\lim_{x\to0}\sin(x)` so it typesets properly and normally. `src/services/sanitizeLatex.ts` strips stray delimiters and catches bad outputs.

### Cloud recognition

`api/convert.ts` is a small Vercel function. It checks the image (type, 4 MB limit), applies a simple per IP rate limit, and sends it to Claude with a prompt asking for just the LaTeX. The API key lives on the server and never reaches the browser.

### The rest

- React 19, Vite, Tailwind, and KaTeX for the preview.
- The drawing board stores drawings as vectors (`src/utils/sketch.ts`), which is why zooming stays crisp and sexy and undo/redo is just replaying a list.
- History lives in IndexedDB.
- The cool little pixel flower in the header is drawn on a canvas from a procedural layout (`src/components/flower/`). It's purely for aesthetics so it stops animating when it's off screen and/or you've asked your OS/browser for reduced motion.

## Running it yourself

You'll need Node 22.12 or newer.

```bash
git clone https://github.com/kaificial/Scribe.git
cd Scribe
npm install
npm run dev
```

Local mode works out of the box. For cloud mode, copy `.env.example` to `.env.local` and add an Anthropic API key:

```
ANTHROPIC_API_KEY=sk-ant-...
```

The dev server serves `/api/convert` itself, so you don't need the Vercel CLI for development.

Other scripts:

```bash
npm test          # vitest
npm run build     # production build into dist/
npm run preview   # serve the build locally (with the same isolation headers)
```

### Deploying

It's set up for Vercel: the static site from `dist/`, the function from `api/`, and the headers from `vercel.json`. Set `ANTHROPIC_API_KEY` in the project's environment variables.

## Project layout

```
api/convert.ts               cloud endpoint (Claude)
src/
  components/
    Converter.tsx            the drawing board, AI mode switch, image prep, result
    Canvas.tsx               drawing, zoom and pan
    Library.tsx              history, model comparison, privacy notes
    flower/                  the animated header flower
  services/
    ocr-worker.ts            local model: download, cache, run
    decode.ts                beam search and loop guard
    tidyLatex.ts             makes model output read like hand-written LaTeX
    sanitizeLatex.ts         strips wrappers, rejects garbage
    cloudAI.ts / localAI.ts  the two backends behind one interface
  utils/sketch.ts            stroke model, rendering, zoom math
```
