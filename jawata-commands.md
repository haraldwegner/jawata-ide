# The commands of jawata-ide

One table: the build and test commands of this repository. An instruction that has someone build or run a check here names a row's command word for word, with the text in `<angle brackets>` filled in, and the folder it runs in. A command that is not in the table is not this repository's way of doing it.

`where` is the folder the command runs in, from the repository's root. `who` is who runs it. Every command goes through `build/with-node.sh`, which puts the Node of `.nvmrc` first on the PATH and says plainly when that Node is not on the machine. `<vsix folder>` is the folder that holds the two .vsix files named by `vsix-hashes.json` (found through JAWATA_VSIX_DIR; no path is in the code). The two planted builds and the guards change node_modules or vsix-hashes.json and restore them: run them one after another, never in parallel. Theia's notices are files in `notices/theia/`, copied once from the pinned Theia tag; the build does not copy them.

| name | where | command | who | what it is for |
|---|---|---|---|---|
| install | . | `bash build/with-node.sh npm install --no-audit --no-fund` | worker | Installs the pinned Theia packages. |
| guards | . | `JAWATA_VSIX_DIR=<vsix folder> bash build/with-node.sh node scripts/guards.mjs` | worker | The four guards: hash, jawata, agpl, ai. One line each, exit 1 on any FAIL. |
| planted | . | `JAWATA_VSIX_DIR=<vsix folder> bash build/with-node.sh node scripts/planted.mjs <break>` | worker | A planted build: `<break>` is hash, jawata, agpl or ai. Plants the break, expects the guards red, restores, expects them green; prints `RED <break>` and `GREEN <break>`. |
| build | . | `JAWATA_VSIX_DIR=<vsix folder> bash build/with-node.sh npm run build` | worker | Composes the app: guards, the two VSIX unpacked into plugins/, the rival list, the Theia build. Run once clean. Browser target only (THEIA_TARGET). |
| unpack | . | `JAWATA_VSIX_DIR=<vsix folder> bash build/with-node.sh node scripts/unpack-vsix.mjs` | worker | Unpacks the two VSIX named by vsix-hashes.json into plugins/<name>/, keeping the `extension/package.json` layout (Theia refuses a .vsix in the plugins folder). Step 2 of `build`, run alone. |
| rivals | . | `bash build/with-node.sh node scripts/rivals.mjs` | worker | Writes generated/rival-extensions.json from the `jawataJava.rivalExtensions` default in the unpacked jawata-java manifest (one copy of the data). Step 3 of `build`, run alone. |
| build-refused | . | `THEIA_TARGET=electron JAWATA_VSIX_DIR=<vsix folder> bash build/with-node.sh npm run build` | worker | The build with a target other than browser: refused with the R9 message, exit 1, no step run. |
| extension-list | . | `bash build/with-node.sh node scripts/check-plugins.mjs` | worker | Checks that plugins/ holds jawata-chat and jawata-java in the layout Theia loads, and nothing else. |
