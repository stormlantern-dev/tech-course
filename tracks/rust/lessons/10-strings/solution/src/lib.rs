/// The first whitespace-separated word of `s`, or "" when there is none.
pub fn first_word(s: &str) -> &str {
    let s = s.trim();
    match s.find(char::is_whitespace) {
        Some(end) => &s[..end],
        None => s,
    }
}

/// The first letter of every word, uppercased: "Grace Brewster Hopper" gives "GBH".
pub fn initials(name: &str) -> String {
    let mut out = String::new();
    let mut at_start = true;
    for c in name.chars() {
        if c.is_whitespace() {
            at_start = true;
        } else if at_start {
            out.push(c.to_ascii_uppercase());
            at_start = false;
        }
    }
    out
}

/// How many of a, e, i, o, u are in `s`, in either case.
pub fn count_vowels(s: &str) -> usize {
    let mut n = 0;
    for c in s.chars() {
        match c.to_ascii_lowercase() {
            'a' | 'e' | 'i' | 'o' | 'u' => n += 1,
            _ => {}
        }
    }
    n
}

/// An amount in cents as euros and cents: 1205 gives "12.05", 7 gives "0.07".
pub fn price(cents: u32) -> String {
    format!("{}.{:02}", cents / 100, cents % 100)
}
