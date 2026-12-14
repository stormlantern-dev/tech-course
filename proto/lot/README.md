# Prototype: the course terminal on LinuxOnTab 2.0

Local only. `./stage.sh`, then open http://localhost:8090/ (Chromium or
Firefox; the page must be cross-origin isolated, which `--isolate` gives).

The page is ours (ghostty-web, the course stylesheet and fonts). Underneath
is LinuxOnTab 2.0's runtime, and the guest boots into `nu` with our
wasm32-wali Rust toolchain (`rustc`, `cargo` with crates.io over https,
`clippy`, `rustfmt`). `?shell=sh` boots to busybox instead, `?net=0` boots
without network, `?mem=` sets the guest memory. The toolchain comes from a lazy disk
(`rustdisk/`, built by `tools/mk-rustdisk.sh`); `?disk=full` uses the old
507 MiB initramfs instead.

Not publishable as it is:

- `lot/wisp-slirp.mjs` is cut out of next.linuxontab.com's page, and the
  rootfs and `wali-bridge.js` are LinuxOnTab's too. The repository has no
  license file (the runtime folder has MIT for its JS); ask before reusing.
- The network goes through LinuxOnTab's own Wisp relay
  (`linuxontab-net.fly.dev`) and DoH relay. A course needs its own.

See NOTES.md, "Prototype on the LinuxOnTab runtime".
