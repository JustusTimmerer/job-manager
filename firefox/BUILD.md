# Build the Firefox add-on

From the repository root or the unpacked reviewer source, run `node firefox/pack.mjs` with Node.js 24. The script runs offline on Linux and Windows and writes the XPI in `firefox/out`. The shipped scripts and icons are copied verbatim. The packer generates the Firefox manifest from the Chrome manifest and reads its release version from `firefox/VERSION`.

To prepare the matching reviewer archive from a release commit, run `git archive --format=zip -o firefox/out/reviewer-source.zip HEAD LICENSE extension firefox`. Upload the XPI and its matching source ZIP as separate files to the Mozilla Developer Hub. Choose **On this site** for the public listing. Desktop-only updates within the same API major need no Mozilla submission.
