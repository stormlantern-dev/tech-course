/// Turns a title into a URL slug: ASCII letters and digits are kept,
/// uppercase letters are lowercased, every run of other characters becomes
/// a single '-', and the result never starts or ends with '-'.
pub fn slugify(s: &str) -> String {
    let mut slug = String::new();
    let mut started = false; // a letter or digit has been kept
    let mut gap = false; // a separator came after the last letter or digit
    for c in s.chars() {
        match c {
            'a'..='z' | 'A'..='Z' | '0'..='9' => {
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
