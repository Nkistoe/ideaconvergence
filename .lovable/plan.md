

## Plan: Intelligent Design Sticky Nav + TrustedBrands Logo Images

### 1. Rework IntelligentDesign as a Sticky Local Navigation

Transform the current single-block section into a sticky navigation layout:

- The section becomes a sticky container (`sticky top-20`) with the "We Believe in Intelligent Design" header at the top
- Below the header, add two navigation-style content blocks side by side: **"Innovative Ideas"** and **"Bespoke Solutions"**
- Each block will be a rounded card with a title, styled consistently with the existing dark theme and gold accent pill
- The section will use `min-h-screen` so content scrolls beneath it while the nav stays pinned

### 2. Replace TrustedBrands Text with Logo Images

- Change the `brands` array from strings to objects with `name` and `logo` properties
- Use placeholder logo image URLs (e.g., `/placeholder.svg`) that can be easily swapped out later
- Replace the `<span>` text inside each brand card with an `<img>` tag displaying the logo
- Keep the same grid layout and card styling

### Files Modified
- `src/components/IntelligentDesign.tsx` — rebuilt as sticky section with two topic blocks
- `src/components/TrustedBrands.tsx` — brand text replaced with images

