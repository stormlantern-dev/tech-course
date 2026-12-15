use hashmaps::*;
use std::collections::HashMap;

fn counts(pairs: &[(&str, usize)]) -> HashMap<String, usize> {
    pairs.iter().map(|(w, n)| (w.to_string(), *n)).collect()
}

#[test]
fn word_count_counts() {
    assert_eq!(word_count("a b a c a"), counts(&[("a", 3), ("b", 1), ("c", 1)]), "word_count(\"a b a c a\")");
}

#[test]
fn word_count_lowercases() {
    assert_eq!(word_count("The cat the"), counts(&[("the", 2), ("cat", 1)]), "word_count(\"The cat the\"): words are lowercased");
}

#[test]
fn word_count_whitespace() {
    assert_eq!(word_count("  one\ttwo\n one  "), counts(&[("one", 2), ("two", 1)]), "split on any whitespace, and runs of it");
    assert_eq!(word_count(""), HashMap::new(), "word_count(\"\") should be empty");
}

#[test]
fn has_duplicates_true() {
    assert!(has_duplicates(&[1, 2, 3, 2]), "has_duplicates([1, 2, 3, 2]) = false, want true");
    assert!(has_duplicates(&[5, 5]), "has_duplicates([5, 5]) = false, want true");
}

#[test]
fn has_duplicates_false() {
    assert!(!has_duplicates(&[1, 2, 3]), "has_duplicates([1, 2, 3]) = true, want false");
    assert!(!has_duplicates(&[]), "has_duplicates([]) = true, want false");
}

#[test]
fn first_repeated_finds_first() {
    assert_eq!(first_repeated("abcbad"), Some('b'), "first_repeated(\"abcbad\"): 'b' is seen again before 'a' is");
    assert_eq!(first_repeated("abca"), Some('a'));
    assert_eq!(first_repeated("héé"), Some('é'));
}

#[test]
fn first_repeated_none() {
    assert_eq!(first_repeated("abc"), None);
    assert_eq!(first_repeated(""), None);
}

#[test]
fn index_by_length_groups() {
    let got = index_by_length(&["hi", "abc", "yo", "x", "ok"]);
    let mut want = HashMap::new();
    want.insert(2, vec!["hi".to_string(), "yo".to_string(), "ok".to_string()]);
    want.insert(3, vec!["abc".to_string()]);
    want.insert(1, vec!["x".to_string()]);
    assert_eq!(got, want, "index_by_length([\"hi\", \"abc\", \"yo\", \"x\", \"ok\"]): groups keep input order");
}

#[test]
fn index_by_length_chars() {
    let got = index_by_length(&["né", "ab"]);
    let mut want = HashMap::new();
    want.insert(2, vec!["né".to_string(), "ab".to_string()]);
    assert_eq!(got, want, "index_by_length([\"né\", \"ab\"]): length in chars, not bytes");
    assert_eq!(index_by_length(&[]), HashMap::new());
}
