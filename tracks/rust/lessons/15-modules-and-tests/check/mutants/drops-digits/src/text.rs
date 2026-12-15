/// slugify, with a bug: digits count as separators.
pub fn slugify(s: &str) -> String {
    let mut slug = String::new();
    let mut started = false;
    let mut gap = false;
    for c in s.chars() {
        match c {
            'a'..='z' | 'A'..='Z' => {
                if gap && started {
                    slug.push('-');
                }
                slug.push(c.to_ascii_lowercase());
                started = true;
                gap = false;
            }
            _ => gap = true,
        }
    }
    slug
}
