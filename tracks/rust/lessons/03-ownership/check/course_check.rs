use ownership::*;

fn strings(v: &[&str]) -> Vec<String> {
    v.iter().map(|s| s.to_string()).collect()
}

#[test]
fn finds_the_first_word() {
    assert_eq!(first_word("hello world"), "hello");
    assert_eq!(first_word("  spaced   out "), "spaced");
    assert_eq!(first_word("single"), "single");
    assert_eq!(first_word(""), "");
}

#[test]
fn greets_everyone() {
    let names = strings(&["Ada", "Grace"]);
    assert_eq!(greet_all(&names), strings(&["Hello, Ada!", "Hello, Grace!"]));
    assert_eq!(names.len(), 2, "the names should still be there");
    assert!(greet_all(&[]).is_empty());
}

#[test]
fn adds_a_suffix_in_place() {
    let mut w = String::from("borrow");
    add_suffix(&mut w, "ed");
    assert_eq!(w, "borrowed");
    add_suffix(&mut w, "");
    assert_eq!(w, "borrowed");
}

#[test]
fn adds_up_lengths() {
    assert_eq!(total_length(&strings(&["one", "three", ""])), 8);
    assert_eq!(total_length(&[]), 0);
}
