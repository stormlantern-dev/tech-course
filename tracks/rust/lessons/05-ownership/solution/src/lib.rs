/// Appends `suffix` to `word`.
pub fn add_suffix(word: &mut String, suffix: &str) {
    word.push_str(suffix);
}

/// Swaps the numbers: `a` gets `b`'s value and `b` gets `a`'s.
pub fn swap_values(a: &mut i32, b: &mut i32) {
    let old_a = *a;
    *a = *b;
    *b = old_a;
}

/// `s` in upper case, followed by "!": "hi" becomes "HI!".
pub fn shout(s: &str) -> String {
    s.to_uppercase() + "!"
}

/// A copy of the longer of `a` and `b` (in bytes); `a` when they tie.
pub fn longer(a: &str, b: &str) -> String {
    if b.len() > a.len() {
        b.to_string()
    } else {
        a.to_string()
    }
}
