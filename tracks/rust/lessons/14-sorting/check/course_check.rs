use sorting::*;
use std::collections::HashMap;

fn strings(words: &[&str]) -> Vec<String> {
    words.iter().map(|w| w.to_string()).collect()
}

#[test]
fn sorted_desc_sorts() {
    assert_eq!(sorted_desc(&[3, 1, 2]), vec![3, 2, 1]);
    assert_eq!(sorted_desc(&[-5, 10, 0, 10, -1]), vec![10, 10, 0, -1, -5]);
    assert_eq!(sorted_desc(&[]), Vec::<i32>::new());
}

#[test]
fn by_length_shortest_first() {
    let mut words = strings(&["banana", "fig", "kiwi"]);
    by_length(&mut words);
    assert_eq!(words, strings(&["fig", "kiwi", "banana"]));
}

#[test]
fn by_length_ties_alphabetically() {
    let mut words = strings(&["pear", "fig", "apple", "kiwi", "date"]);
    by_length(&mut words);
    assert_eq!(words, strings(&["fig", "date", "kiwi", "pear", "apple"]), "words of the same length go alphabetically");
}

fn counts(pairs: &[(&str, usize)]) -> HashMap<String, usize> {
    pairs.iter().map(|(w, n)| (w.to_string(), *n)).collect()
}

fn pairs(list: &[(&str, usize)]) -> Vec<(String, usize)> {
    list.iter().map(|(w, n)| (w.to_string(), *n)).collect()
}

#[test]
fn top_words_by_count() {
    let c = counts(&[("a", 1), ("b", 5), ("c", 3)]);
    assert_eq!(top_words(&c, 2), pairs(&[("b", 5), ("c", 3)]), "highest count first, at most n");
}

#[test]
fn top_words_ties_alphabetically() {
    let c = counts(&[("pear", 2), ("apple", 2), ("fig", 7), ("date", 2)]);
    assert_eq!(top_words(&c, 3), pairs(&[("fig", 7), ("apple", 2), ("date", 2)]), "equal counts go alphabetically by word");
}

#[test]
fn top_words_fewer_than_n() {
    let c = counts(&[("x", 1), ("y", 2)]);
    assert_eq!(top_words(&c, 10), pairs(&[("y", 2), ("x", 1)]), "fewer than n words: return them all");
    assert_eq!(top_words(&c, 0), pairs(&[]), "top_words(.., 0) should be empty");
    assert_eq!(top_words(&HashMap::new(), 3), pairs(&[]));
}

#[test]
fn sort_scores_ascending() {
    let mut s = vec![2.5, -1.0, 10.0, 0.5, 2.5];
    sort_scores(&mut s);
    assert_eq!(s, vec![-1.0, 0.5, 2.5, 2.5, 10.0]);
    let mut empty: Vec<f64> = vec![];
    sort_scores(&mut empty);
    assert_eq!(empty, Vec::<f64>::new());
}
