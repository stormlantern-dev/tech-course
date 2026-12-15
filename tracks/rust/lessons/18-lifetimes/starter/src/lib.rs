/// The longer of `a` and `b` in bytes; `a` when they are equally long.
pub fn longest<'a>(a: &'a str, b: &'a str) -> &'a str {
    todo!()
}

/// The first word of `full` (up to the first space) and the rest, both
/// without spaces around them: "Ada King Lovelace" gives ("Ada", "King Lovelace").
pub fn split_name(full: &str) -> (&str, &str) {
    todo!()
}

/// A view of a text, split into words.
pub struct Words<'a> {
    text: &'a str,
}

impl<'a> Words<'a> {
    /// Words of `text`.
    pub fn new(text: &'a str) -> Self {
        todo!()
    }

    /// The first of the longest whitespace-separated words, or "" when
    /// there are none.
    pub fn longest_word(&self) -> &'a str {
        todo!()
    }
}
