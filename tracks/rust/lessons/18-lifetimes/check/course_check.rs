use lifetimes::*;

#[test]
fn longest_picks_the_longer() {
    assert_eq!(longest("apple", "fig"), "apple");
    assert_eq!(longest("fig", "banana"), "banana");
    assert_eq!(longest("", "x"), "x");
}

#[test]
fn longest_prefers_a_on_a_tie() {
    assert_eq!(longest("abc", "xyz"), "abc", "longest(\"abc\", \"xyz\") should be the first one");
    assert_eq!(longest("", ""), "");
}

#[test]
fn longest_counts_bytes() {
    // "héé" is 3 characters but 5 bytes.
    assert_eq!(longest("abcd", "héé"), "héé", "longest(\"abcd\", \"héé\"): \"héé\" is 5 bytes");
}

#[test]
fn split_name_splits_at_the_first_space() {
    assert_eq!(split_name("Ada King Lovelace"), ("Ada", "King Lovelace"));
    assert_eq!(split_name("Grace Hopper"), ("Grace", "Hopper"));
}

#[test]
fn split_name_trims() {
    assert_eq!(split_name("  Alan   Turing  "), ("Alan", "Turing"));
}

#[test]
fn split_name_with_one_word() {
    assert_eq!(split_name("Linus"), ("Linus", ""));
    assert_eq!(split_name(" Linus "), ("Linus", ""));
}

#[test]
fn split_name_of_nothing() {
    assert_eq!(split_name(""), ("", ""));
    assert_eq!(split_name("   "), ("", ""));
}

#[test]
fn longest_word() {
    assert_eq!(Words::new("the quick brown fox").longest_word(), "quick");
    assert_eq!(Words::new("  a\tbb\nccc  ").longest_word(), "ccc");
}

#[test]
fn longest_word_takes_the_first_on_a_tie() {
    assert_eq!(Words::new("one two six").longest_word(), "one", "of three 3-letter words, the first");
}

#[test]
fn longest_word_of_nothing() {
    assert_eq!(Words::new("").longest_word(), "");
    assert_eq!(Words::new("   ").longest_word(), "");
}

#[test]
fn longest_word_outlives_words() {
    let text = String::from("a bb ccc dd");
    let word;
    {
        let words = Words::new(&text);
        word = words.longest_word();
    }
    assert_eq!(word, "ccc");
}
