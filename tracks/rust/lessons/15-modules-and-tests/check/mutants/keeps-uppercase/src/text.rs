/// slugify, with a bug: it keeps uppercase letters.
pub fn slugify(s: &str) -> String {
    let mut slug = String::new();
    let mut started = false;
    let mut gap = false;
    for c in s.chars() {
        match c {
            'a'..='z' | 'A'..='Z' | '0'..='9' => {
                if gap && started {
                    slug.push('-');
                }
                slug.push(c);
                started = true;
                gap = false;
            }
            _ => gap = true,
        }
    }
    slug
}
