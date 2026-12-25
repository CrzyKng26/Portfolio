# Higgsfield shot list

The site has two film slots that are empty today. Each one switches on by itself when its file exists: put the
file in `public/videos/` with the exact name below and rebuild. No code change is needed, and without the file
the page falls back to what it shows now.

| Slot | File | Where it shows | Without it |
| --- | --- | --- | --- |
| Living portrait | `public/videos/portrait.mp4` | About section, inside the portrait frame | The still photograph |
| Contact ambience | `public/videos/contact.mp4` | Behind "Let's build something useful." | The violet gradient |

`.webm` works too (`portrait.webm`, `contact.webm`). Keep each file under about 3 MB.

## Why these were not generated automatically

- The Higgsfield connector available to Claude is read-only: it can list models and past generations, but it has
  no tool that starts a generation.
- The connected Higgsfield workspace is on the free plan with 0 credits (checked on 2026-11-12).

So these two clips have to be generated in Higgsfield itself. The settings and prompts below are ready to paste.

## Shot 1: living portrait

- **Start image:** `public/images/profile/kannan-hero-1080.webp`. Use the same image as the **end image** so the
  clip loops without a jump.
- **Model:** Minimax Hailuo (variant `minimax-2.3`) for natural faces, or Cinema Studio Video 3.0.
- **Aspect ratio:** 3:4. **Duration:** 6 s. **Audio:** off.
- **Prompt:**

  > A subtle living portrait. The man keeps a calm, confident expression, blinks once and breathes naturally,
  > with a very slight turn of the head towards the camera. The city lights behind him drift softly out of focus.
  > Very slow push-in. Locked framing, no cuts, no new objects, no text. Photorealistic, natural skin, the same
  > suit and glasses throughout.

- **Check before using it:** the face must still look like you in every frame. If it drifts, regenerate with a
  shorter duration or lower motion.

## Shot 2: contact ambience

- **Start image:** none (text to video). If the model accepts a start and end image, reuse the first frame as the
  end frame for a clean loop.
- **Model:** Cinema Studio Video 3.0, or Seedance 2.0.
- **Aspect ratio:** 16:9 (or 21:9). **Duration:** 8 s. **Audio:** off.
- **Prompt:**

  > Macro shot of liquid chrome flowing slowly across a black studio floor. A thin iridescent film on the metal
  > shifts between violet, cyan and soft pink. Shallow depth of field, soft studio highlights, slow continuous
  > motion, no camera cuts, no text, no logos. Dark background with deep blacks.

- **Check before using it:** the clip is blended over the dark background at about 40%, so it should be mostly
  black with bright highlights. A bright clip will wash out the headline.

## Preparing a clip for the site

Trim it to one clean loop, remove the audio track and compress it. With ffmpeg:

```bash
ffmpeg -i input.mp4 -an -vf "scale=-2:900" -c:v libx264 -crf 26 -preset slow -movflags +faststart public/videos/portrait.mp4
```

For the contact clip use `scale=1600:-2` and the output name `public/videos/contact.mp4`.

## Project films

The films on the project screens are not AI-generated: they are real scroll-throughs of the live sites, recorded
by `npm run films` (see `scripts/capture-project-films.mjs`). To show a different clip for a project, save it in
`public/videos/` and point that project's `film` and `poster` fields in `src/data/portfolio.ts` at it.
