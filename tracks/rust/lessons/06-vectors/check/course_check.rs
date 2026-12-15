use vectors::*;

fn strings(v: &[&str]) -> Vec<String> {
    v.iter().map(|s| s.to_string()).collect()
}

#[test]
fn greets_everyone() {
    let names = strings(&["Ada", "Grace"]);
    let got = greet_all(&names);
    assert_eq!(
        got,
        strings(&["Hello, Ada!", "Hello, Grace!"]),
        "greet_all([\"Ada\", \"Grace\"])"
    );
    assert_eq!(
        names,
        strings(&["Ada", "Grace"]),
        "the caller's names should be unchanged"
    );
}

#[test]
fn greets_nobody() {
    let got = greet_all(&[]);
    assert!(got.is_empty(), "greet_all([]) = {got:?}, want []");
}

#[test]
fn adds_up_lengths() {
    for (words, want) in [
        (strings(&["one", "three", ""]), 8),
        (strings(&["héé"]), 5),
        (strings(&[]), 0),
    ] {
        let got = total_length(&words);
        assert_eq!(got, want, "total_length({words:?}) = {got}, want {want}");
    }
}

#[test]
fn keeps_the_evens() {
    for (numbers, want) in [
        (vec![1, 2, 3, 4, 5, 6], vec![2, 4, 6]),
        (vec![-4, -3, 0, 7], vec![-4, 0]),
        (vec![1, 3, 5], vec![]),
        (vec![], vec![]),
    ] {
        let got = evens(&numbers);
        assert_eq!(got, want, "evens({numbers:?}) = {got:?}, want {want:?}");
    }
}

#[test]
fn doubles_in_place() {
    for (start, want) in [
        (vec![1, -2, 3], vec![2, -4, 6]),
        (vec![0], vec![0]),
        (vec![], vec![]),
    ] {
        let mut numbers = start.clone();
        double_all(&mut numbers);
        assert_eq!(
            numbers, want,
            "after double_all({start:?}): {numbers:?}, want {want:?}"
        );
    }
}
