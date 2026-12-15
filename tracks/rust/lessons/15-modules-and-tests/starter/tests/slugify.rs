use slugs::text::slugify;

#[test]
fn keeps_a_plain_word() {
    assert_eq!(slugify("hello"), "hello");
}
