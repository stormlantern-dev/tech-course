/// slugify, with a bug: a separator at the end leaves a trailing '-'.
pub fn slugify(s: &str) -> String {
    let mut slug = String::new();
    let mut started = false;
    let mut gap = false;
    for c in s.chars() {
        match c {
            'a'..='z' | 'A'..='Z' | '0'..='9' => {
                slug.push(c.to_ascii_lowercase());
                started = true;
                gap = false;
            }
            _ => {
                if started && !gap {
                    slug.push('-');
                }
                gap = true;
            }
        }
    }
    slug
}
