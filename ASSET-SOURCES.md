# Gallery asset sources

- `assets/social/eda-akturk.png`: minimal social preview using Eda’s existing wordmark and approved homepage headline in self-hosted DM Sans on a plain background, with no portrait or extra graphics. Regenerate with `python3 scripts/render-social.py` (Pillow required only for this optional step).

The October 2026 local redesign retains the site's existing photographs, captions, font files, and destination links. Gallery content and ordering now live in `content/gallery.mjs`; `npm run build` renders them into the static Work, Writing, and Events pages.

Additional images:

- `assets/turkish-course-landscape.png`: fantasy landscape supplied directly by Eda on November 10, 2026 for the [Turkish-language smart contract course](https://smart-contract-developer-course-tr.vercel.app/). Uses the standard centered cover crop to fill the Projects and Community card; responsive WebP versions use the existing optimizer. No text or flag has been added.

- `assets/cover-chatgpt-question.png`: original pixel-art cover from [What Happens When You Ask ChatGPT a Question?](https://pushtoprodstudio.substack.com/p/what-happens-when-you-ask-chatgpt), published November 8, 2026. [Original image](https://substack-post-media.s3.amazonaws.com/public/images/a6eaa7f5-bdf4-457f-9a2b-484fffc06f7b_1731x909.png). Uses the shared centered 16:9 Writing card crop; the diagram and labels remain within the frame.
- `assets/cover-grok-bot.png`: original cover from [Building a company in 3 days with Grok Bot](https://pushtoprodstudio.substack.com/p/building-a-company-in-3-days-with). [Original image](https://substack-post-media.s3.amazonaws.com/public/images/644fba67-4fe4-4e85-8c00-fbf6d3ba7e10_1731x909.png).
- `assets/cover-jev-diagram.png`: the System 1 / System 2 comparison diagram supplied directly by Eda for [JEV for everyone else](https://pushtoprodstudio.substack.com/p/jev-for-everyone-else). The source remains unchanged and uncropped. CSS extends its white paper to the edges of the shared rounded 16:9 thumbnail frame so no diagram text is lost.
- `assets/ef-garden.png`: official forest/garden illustration from [The Ethereum Foundation’s Vision](https://blog.ethereum.org/2025/04/28/ef-vision). [Original image](https://storage.googleapis.com/ethereum-hackmd/upload_d984abf1f8154b4a02f8b742f328b5e9.png). Illustrative branding, not an image of Eda’s grant.
- `assets/ethglobal-tokyo.jpg`: official nighttime city illustration from [ETHGlobal Tokyo](https://ethglobal.com/events/tokyo). [Original image](https://ethglobal.b-cdn.net/events/tokyo/images/g1sax/default.jpg). Used as branding for hackathon judging.

- `assets/talk-intents.jpg`: the thumbnail of the [existing ETHCC recording](https://www.youtube.com/watch?v=-nKZEl3M9oY).
- `assets/talk-seoul.jpg`: the thumbnail of [Eda’s ETH Seoul 2024 workshop](https://www.youtube.com/watch?v=FYuDggnYpFA&t=72s), supplied by Eda. The title was checked against YouTube metadata, and the link preserves the 1:12 start time.
- `assets/talk-warp-routes.jpg`: the original 1280 × 720 [YouTube thumbnail](https://i.ytimg.com/vi/9FBxWEY2kx4/maxresdefault.jpg) for [Build onchain with Hyperlane Warp Routes](https://www.youtube.com/watch?v=9FBxWEY2kx4&t=2s), requested by Eda. Responsive WebP copies preserve the entire 16:9 thumbnail, including its text and logos.

- `assets/claude-hats.png`: the original image from [2 Hours in Line for a Free Hat](https://pushtoprodstudio.substack.com/p/2-hours-in-line-for-a-free-hat), copied from the existing local project asset. [Original image](https://substack-post-media.s3.amazonaws.com/public/images/79e3e5a7-defc-4470-8539-53ff1db1d17a_882x802.png).
- `assets/cover-lovable.png`: an image from [On Lovable](https://pushtoprodstudio.substack.com/p/on-lovable). [Original image](https://substack-post-media.s3.amazonaws.com/public/images/57a8ad67-b27c-4e8c-a432-4f939a51e7d3_1866x932.png).
- `assets/cover-intents.png`: original cover from [A Developer’s Guide to Intents](https://paragraph.com/@edatweets/a-developer-s-guide-to-intents-the-open-intents-framework).
- `assets/cover-hyperlane.png`: original cover from [A Developer’s Guide to Interoperability with Hyperlane](https://paragraph.com/@edatweets/a-developer-s-guide-to-interoperability-with-hyperlane).
- `assets/cover-zk.png`: original cover from [Zero-Knowledge Proofs in Plain English](https://paragraph.com/@edatweets/zero-knowledge-proofs-in-plain-english).
- `assets/batches-onboarding.png`: BG Onboarding Batches artwork supplied directly by Eda on October 9, 2026, replacing the general BuidlGuidl illustration.
- `assets/talk-web3.jpg`: the thumbnail of the [first video in the Web2 to Web3 series](https://www.youtube.com/watch?v=zuJ-elbo88E).
- `assets/builder-show-wide.png`: a landscape extension of The Builder Show artwork supplied by Eda, made with the built-in imagegen tool on October 9, 2026. The blue background extends at the sides to fit the same 16:9 card format as the other videos. Original: `assets/builder-show-hosts.png`.

The grant and judging entries use original artwork from the organizations’ official websites. The Seoul card links directly to Eda’s workshop recording and uses its thumbnail. Gallery titles and source links are always visible. Writing, talk, and event cards link directly to their destination; the podcast, video series, and Projects and Community cards have descriptions on desktop and mobile. The podcast, zero-knowledge guide, Claude post, and intents guide also include links to Eda’s X announcements supplied on October 9, 2026. Images have no added padding or colored background, and CSS gently reduces saturation until hover or keyboard focus. The contact address was supplied by Eda for this redesign.

The Work page groups longer videos (the podcast and series), talks and workshops (including demos), and projects and community work. The Web2 to Web3 card links to the full playlist supplied by Eda: https://www.youtube.com/watch?v=zuJ-elbo88E&list=PLJz1HruEnenAf80uOfDwBPqaliJkjKg69.

- `assets/demo-hyperlane-opening.png`: the unedited opening frame at 0:00.1 from [Hyperlane’s MCP demo](https://x.com/hyperlane/status/1935063992827092996), captured from the video and selected by Eda from the preview options. Replaces the original AI artwork thumbnail with Eda presenting.
- `assets/demo-onchainkit.jpg`: original video thumbnail from [Eda’s Scaffold-ETH 2 and OnchainKit demo](https://x.com/edatweets_/status/1823003723548762597). [Original image](https://pbs.twimg.com/ext_tw_video_thumb/1823002994163732480/pu/img/uzQuMZHpWvRMGUjT.jpg).

## Testimonial media

The single-row testimonial cards retain their original quotes and source posts. Images are local WebP copies, displayed uncropped; no X widgets, remote image requests, or third-party scripts are required at runtime.

- `assets/testimonials/ethereum-course.webp`: the YouTube playlist preview from [Austin Griffith's post](https://x.com/austingriffith/status/1570794474812633088), linking to the original Web2 to Web3 playlist.
- `assets/testimonials/eigenlayer-landscape.webp`: the attached EigenLayer AVS ecosystem diagram in [Nader Dabit's post](https://x.com/dabit3/status/1817912307453735112).
- `assets/testimonials/devcon-award.webp`: the attached award-stage photograph in [ETHIstanbul's post](https://x.com/ETHIstanbul/status/1581016882639179777).
- `assets/testimonials/mina-zkapps.webp`: the original Open Graph cover from [the Mina article linked in the quoted post](https://eda.hashnode.dev/zero-knowledge-building-zkapps-mina-protocol).
- `assets/testimonials/lens-guide.webp`: the original Open Graph cover from [the Lens article linked in the quoted post](https://eda.hashnode.dev/web3-social-and-building-withlens-protocol).
- `assets/testimonials/avatar-*.webp`: the six X authors' public profile images returned alongside those original posts by X's public syndication endpoint. Narb's non-X transcript testimonial retains its initial avatar. Jon's quoted post links to an article but has no attached photo; it uses a text link preview rather than an invented image.

The three featured testimonials on the homepage link separately to the endorsement, the post it quotes, and the project. The Hyperlane card shows the title of the article shared in [Eda’s October post](https://x.com/edatweets_/status/1848061124408983829). The other two cards use excerpts of Eda’s posts, as preserved in [The Protocol Press](https://paragraph.com/@developerjoy/the-protocol-press-1-gm-edition) and [Alpha Please](https://www.alphaplease.com/p/lens-protocol-web3-social-media).

## Local preview

Gallery cards use WebP derivatives in `assets/thumbnails/`, generated from the original assets above with `scripts/optimize_images.py` (480/960/1440px maximum widths, quality 85). These preserve the original artwork and aspect ratios; the existing CSS controls the displayed crop. Source assets and full-size photo links remain intact. The November 2026 update includes the latest ChatGPT explainer cover.

- `assets/fonts/dm-sans-medium.ttf`: official weight-500 DM Sans from [Google Fonts](https://fonts.googleapis.com/css2?family=DM+Sans:wght@500&display=swap), under the existing `assets/fonts/OFL-DM-Sans.txt` license. Used only by the Work/Writing card titles; the existing regular/semibold faces and other pages are unchanged.

Run `npm run dev` (requires Node.js and Python 3), then visit http://127.0.0.1:3000. The site is plain HTML, CSS, and JavaScript with a dependency-free static generation step and no external runtime dependencies. No remote changes are needed to preview it.

## Builder Show image edit

Mode: built-in imagegen. Saved output: `assets/builder-show-wide.png`.

Prompt: Edit target: the supplied square Builder Show artwork. Create a 16:9 landscape website thumbnail by extending ONLY the left and right sides with the exact same flat periwinkle blue background. Keep the original square artwork centered at full canvas height, completely visible and unchanged: preserve both people's faces, hair, bodies, poses, clothing, the BuidlGuidl logo, the exact text THE BUILDER SHOW, and the existing illustrations. Do not crop the original at all. Do not redraw, beautify, or alter either face. The added side areas should be plain matching blue, no new objects or text. Output a 16:9 landscape image.

## Writing archive

The Writing page has compact links to the current Substack and earlier Paragraph and Hashnode blogs. The About Me “writing online since 2021” note is supported by [My Web3 Journey: Day 50 of #100daysofWeb3](https://eda.hashnode.dev/my-web3-journey-day-50-of-100daysofweb3), whose page displays November 20, 2021. JEV’s card shows 2026, matching its existing publication date in the content data.

- `assets/100-days-web3.png`: My Web3 Journey: Day 100 of #100daysofWeb3 cover supplied directly by Eda on October 9, 2026, replacing the portrait on the challenge card.

- `assets/cover-defi-gho.png`: original cover from [A Developer’s Intro to DeFi & Building w/GHO](https://paragraph.com/@edatweets/a-developer-s-intro-to-defi-building-w-gho). [Original image](https://storage.googleapis.com/papyrus_images/a693f15542b3e786e81c9d2c4242b9cfd4b8f2314f182205e7fd5cc03083150a.png). The article metadata gives a publication date of January 26, 2024.

- `assets/fuel-dapp-toolkit.jpg`: original screenshot from [Eda’s Fuel toolkit announcement](https://x.com/edatweets_/status/1645468100874076172). [Original image](https://pbs.twimg.com/media/FtXf5u3WcAAyy-l.jpg?name=orig). The [repository](https://github.com/edakturk14/fuel-dapp-template) provides the linked video demo and documents the toolkit features. Eda’s March 5 and April 10, 2023 posts credit the collaboration with Carlos.

- `assets/bg-shipping-log-36.webp`: original thumbnail from [BG Shipping Log #36](https://buidlguidl.substack.com/p/bg-shipping-log-36). [Original image](https://substack-post-media.s3.amazonaws.com/public/images/0fd6c659-cce0-41d4-83be-4d208f71e778_460x241.webp).

## Experience organization marks

Small local marks beside organization names, added November 6, 2026. These are decorative alongside the visible names; they have empty alt text.

- `assets/logos/hyperlane.png`: [Hyperlane’s official touch icon](https://cdn.prod.website-files.com/6686ac1afeef42fcf1929457/69972a991967ee30bc664a6f_256x256_favicon-hyp.png), linked from hyperlane.xyz.
- `assets/logos/world-bank.svg`: globe symbol component from [World Bank Group’s official vector logo](https://www.worldbank.org/content/dam/wbr/logo/wbg-logo-about-en.svg), with padded bounds. Replaces the low-resolution favicon.
- `assets/logos/cisco.svg`: the unmodified inline header logo from [Cisco’s homepage](https://www.cisco.com/).
- `assets/logos/ethereum.png`: Ethereum’s site icon, retrieved from [Google’s favicon cache for ethereum.org](https://www.google.com/s2/favicons?domain=ethereum.org&sz=64).
- `assets/logos/ge.png`: GE HealthCare’s site icon, retrieved from [Google’s favicon cache for gehealthcare.com](https://www.google.com/s2/favicons?domain=gehealthcare.com&sz=64).

Assets are served locally; page visitors do not request these third-party favicon services.

- `assets/logos/hyperlane-wordmark.svg`: transparent navigation wordmark extracted from [Hyperlane's official homepage](https://hyperlane.xyz/); the site's CSS-variable fill is resolved to a static color for standalone SVG use.
- `assets/logos/world-bank-wordmark.svg`: unmodified transparent [World Bank Group official vector wordmark](https://www.worldbank.org/content/dam/wbr/logo/wbg-logo-about-en.svg). Homepage wordmarks share a monochrome CSS treatment in each theme; existing experience-page icons are unchanged.
- `assets/logos/ethereum-foundation.svg`: transparent navigation wordmark from the [Ethereum Foundation’s official homepage](https://ethereum.foundation/), with the site-specific class removed. Its viewBox, paths, and colors are unchanged; it shares the homepage’s monochrome CSS treatment. Eda confirmed the Foundation work was consulting, not employment; “I’ve worked with” includes both employers and consulting clients.

- `assets/logos/buidlguidl.svg`: unmodified [BuidlGuidl wordmark](https://buidlguidl.com/logo.svg), used in the official [BuidlGuidl homepage](https://buidlguidl.com/) header. The homepage’s static “Previously at” row represents Eda’s work history, not client relationships. Dark mode uses a CSS monochrome treatment for the wordmark’s readability.

- `assets/logos/koc.svg`: complete red spiral component from the university’s vector logo, [archived on Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Ko%C3%A7_University_logo.svg), with padded bounds. Replaces the cropped favicon. Original vector paths and colors are preserved.

## Personal brand

- `assets/fonts/newsreader-italic-450.woff2`: genuine Newsreader Latin italic at weight 450, [served by Google Fonts](https://fonts.googleapis.com/css2?family=Newsreader:ital,opsz,wght@1,6..72,450&display=swap) and self-hosted for the Home headline only. It uses the same SIL Open Font License in `assets/fonts/OFL-Newsreader.txt`; existing Projects/Writing font files and weights are unchanged.
- `assets/logos/eda-akturk-wordmark.png` and `eda-akturk-wordmark-ivory.png`: Eda’s supplied lowercase wordmark, with its white screenshot background removed and the exact letterforms retained. The theme variants use the palette’s navy (#000029) and cool gray (#DCDEE2); the legacy ivory filename is retained for compatibility.
- `assets/logos/push-to-prod-wordmark.png` and `push-to-prod-wordmark-light.png`: Eda’s supplied Push to Prod Studio wordmark, cropped and recolored using the original alpha to retain the letterforms. It uses the source maroon (#5A001B) in light mode and the site’s cool gray (#DCDEE2) in dark mode and on the social sharing card.
- `favicon.svg`, `favicon.ico`, `favicon-16x16.png`, `favicon-32x32.png` and `apple-touch-icon.png`: Eda’s approved up-right arrow mockup, in brand maroon (#5A001B) on a rounded cream tile (#F7EEE5) for both light and dark tabs. The ICO includes 16/32/48/64px sizes; the touch icon is 180px.
