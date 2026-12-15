use slugs::text::slugify;

#[test]
fn keeps_a_plain_word() {
    assert_eq!(slugify("hello"), "hello");
}

#[test]
fn lowercases_letters() {
    assert_eq!(slugify("Hello World"), "hello-world");
}

#[test]
fn collapses_a_run_of_separators() {
    assert_eq!(slugify("a  --  b"), "a-b");
}

#[test]
fn no_dash_at_the_start() {
    assert_eq!(slugify("  ...go"), "go");
}

#[test]
fn no_dash_at_the_end() {
    assert_eq!(slugify("go!!"), "go");
}

#[test]
fn keeps_digits() {
    assert_eq!(slugify("Rust 2024"), "rust-2024");
}

#[test]
fn non_ascii_letters_are_separators() {
    assert_eq!(slugify("café au lait"), "caf-au-lait");
}

#[test]
fn only_separators_give_an_empty_slug() {
    assert_eq!(slugify(" -!- "), "");
    assert_eq!(slugify(""), "");
}
