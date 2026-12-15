use iterators::*;

fn strings(words: &[&str]) -> Vec<String> {
    words.iter().map(|w| w.to_string()).collect()
}

#[test]
fn total_length_adds_lengths() {
    assert_eq!(total_length(&strings(&["one", "three", ""])), 8, "total_length([\"one\", \"three\", \"\"])");
    assert_eq!(total_length(&[]), 0, "total_length([]) should be 0");
}

#[test]
fn squares_of_evens_keeps_evens() {
    assert_eq!(squares_of_evens(&[1, 2, 3, 4]), vec![4, 16]);
    assert_eq!(squares_of_evens(&[6, 0, 5]), vec![36, 0], "keep the order, and 0 is even");
}

#[test]
fn squares_of_evens_negative() {
    assert_eq!(squares_of_evens(&[-4, -3, 2]), vec![16, 4], "negative even numbers count too");
}

#[test]
fn squares_of_evens_none() {
    assert_eq!(squares_of_evens(&[1, 3]), Vec::<i32>::new());
    assert_eq!(squares_of_evens(&[]), Vec::<i32>::new());
}

#[test]
fn count_long_words_counts() {
    assert_eq!(count_long_words("the quick brown fox", 4), 2, "count_long_words(\"the quick brown fox\", 4)");
    assert_eq!(count_long_words("  a   bb  ccc ", 2), 2, "count_long_words(\"  a   bb  ccc \", 2): extra spaces are not words");
    assert_eq!(count_long_words("", 1), 0, "count_long_words(\"\", 1)");
}

#[test]
fn count_long_words_counts_chars() {
    assert_eq!(count_long_words("café über", 5), 0, "count_long_words(\"café über\", 5): count chars, not bytes");
    assert_eq!(count_long_words("café über", 4), 2, "count_long_words(\"café über\", 4)");
}

#[test]
fn average_of_values() {
    assert_eq!(average(&[1.0, 2.0, 3.0, 6.0]), Some(3.0));
    assert_eq!(average(&[2.5]), Some(2.5));
    assert_eq!(average(&[-1.0, 2.0]), Some(0.5));
}

#[test]
fn average_of_nothing() {
    assert_eq!(average(&[]), None, "average([]) should be None");
}

#[test]
fn positions_finds_all() {
    assert_eq!(positions(&[7, 1, 7, 7, 2], 7), vec![0, 2, 3]);
    assert_eq!(positions(&[1, 2, 3], 3), vec![2]);
}

#[test]
fn positions_none() {
    assert_eq!(positions(&[1, 2, 3], 9), Vec::<usize>::new());
    assert_eq!(positions(&[], 1), Vec::<usize>::new());
}
