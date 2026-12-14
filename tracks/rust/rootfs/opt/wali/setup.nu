# The Rust course's shell setup. The guest's init runs Nushell with
# `--execute "source /opt/wali/setup.nu"`, so what this file defines stays
# defined at the prompt. The course's archive puts this file over the base
# system's own setup.nu (web/wali.js). HOME is /root; everything here is
# redone on every boot. Everything below is plain Nushell.

# Cargo: crates from the vendored set in the system (serde, serde_json,
# rand and what they need), so nothing needs the network.
let t = "/opt/wali/test"
cp $"($t)/cargo-config.toml" /root/.cargo/config.toml
if ($env.WALI_VENDOR? == "1") { open --raw $"($t)/vendor-config.toml" | save --append /root/.cargo/config.toml }

# ~/course is the page's (kept in the browser); progress goes in it too,
# in .state, which the page keeps under its own key.
$env.COURSE_WORK = "/root/course"
$env.COURSE_STATE = "/root/course/.state"

source /opt/training/trainer.nu
source /opt/course/look.nu

def version-of-rust [] { ^rustc --version | split row " " | get 1 }

# The welcome text, wrapped to the terminal's width.
def "course banner" [] {
    let cols = (course width)
    let width = ([$cols 64] | math min)
    let rule = ("" | fill --character "━" --width ($width - 2) | ansi gradient --fgstart '0xfab387' --fgend '0xcba6f7')
    let say = {|text| print ($text | course wrap $cols) }
    print ""
    do $say $"(ansi { fg: $MOCHA.peach attr: b })\u{e7a8}  Welcome to the Rust course!(ansi reset)"
    print $"  ($rule)"
    do $say $"(ansi { fg: $MOCHA.subtext })A real Linux with the Rust (version-of-rust) toolchain runs in your browser tab, compiled to WebAssembly. Write code in the editor, run it here. This shell is Nushell.(ansi reset)"
    print ""
    let done = (course done | length)
    let next = (course next)
    if $done > 0 and $next != null {
        do $say $"(ansi { fg: $MOCHA.green })\u{f02d}(ansi reset)  Welcome back: ($done) of ($env.COURSE_TOTAL) done. Continue with (ansi { fg: $MOCHA.peach })lesson ($next)(ansi reset)."
    } else if $done > 0 {
        do $say $"(ansi { fg: $MOCHA.green })\u{f02d}(ansi reset)  Welcome back: all ($env.COURSE_TOTAL) lessons done. (ansi { fg: $MOCHA.peach })lesson reset(ansi reset) starts over."
    } else {
        do $say $"(ansi { fg: $MOCHA.green })\u{f02d}(ansi reset)  Pick a lesson on the left, or type (ansi { fg: $MOCHA.peach })lesson 1(ansi reset) to start."
    }
    print ""
}

course banner
