use ownership::*;

#[test]
fn adds_a_suffix_in_place() {
    let mut w = String::from("borrow");
    add_suffix(&mut w, "ed");
    assert_eq!(w, "borrowed", "add_suffix(\"borrow\", \"ed\")");
    add_suffix(&mut w, "");
    assert_eq!(w, "borrowed", "add_suffix(\"borrowed\", \"\")");
}

#[test]
fn swaps_values() {
    for (x, y) in [(1, 2), (-7, 40), (5, 5)] {
        let mut a = x;
        let mut b = y;
        swap_values(&mut a, &mut b);
        assert_eq!(
            (a, b),
            (y, x),
            "after swap_values with a = {x}, b = {y}: a = {a}, b = {b}, want a = {y}, b = {x}"
        );
    }
}

#[test]
fn shouts() {
    for (s, want) in [("hi", "HI!"), ("Hello, Rust", "HELLO, RUST!"), ("", "!")] {
        let got = shout(s);
        assert_eq!(got, want, "shout({s:?}) = {got:?}, want {want:?}");
    }
}

#[test]
fn shout_takes_a_borrowed_string() {
    let name = String::from("ada");
    let got = shout(&name);
    assert_eq!(
        got, "ADA!",
        "shout(&String::from(\"ada\")) = {got:?}, want \"ADA!\""
    );
    assert_eq!(name, "ada", "the caller's String should be unchanged");
}

#[test]
fn picks_the_longer() {
    for (a, b, want) in [
        ("apple", "fig", "apple"),
        ("fig", "banana", "banana"),
        ("", "x", "x"),
    ] {
        let got = longer(a, b);
        assert_eq!(got, want, "longer({a:?}, {b:?}) = {got:?}, want {want:?}");
    }
}

#[test]
fn longer_picks_a_on_a_tie() {
    for (a, b) in [("cat", "dog"), ("", "")] {
        let got = longer(a, b);
        assert_eq!(got, a, "longer({a:?}, {b:?}) = {got:?}, want {a:?}");
    }
}

#[test]
fn longer_counts_bytes() {
    // "héé" is 3 characters but 5 bytes.
    let got = longer("abcd", "héé");
    assert_eq!(
        got, "héé",
        "longer(\"abcd\", \"héé\") = {got:?}, want \"héé\" (5 bytes)"
    );
}
