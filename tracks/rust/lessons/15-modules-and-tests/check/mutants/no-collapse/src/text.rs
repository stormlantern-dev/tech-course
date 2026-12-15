/// slugify, with a bug: every separator between two words becomes its own '-'.
pub fn slugify(s: &str) -> String {
    let mut slug = String::new();
    let mut started = false;
    let mut gap = 0;
    for c in s.chars() {
        match c {
            'a'..='z' | 'A'..='Z' | '0'..='9' => {
                if started {
                    for _ in 0..gap {
                        slug.push('-');
                    }
                }
                slug.push(c.to_ascii_lowercase());
                started = true;
                gap = 0;
            }
            _ => gap += 1,
        }
    }
    slug
}
