use strings::*;

fn word(s: &str, want: &str) {
    let got = first_word(s);
    assert_eq!(got, want, "first_word({s:?}) = {got:?}, want {want:?}");
}

#[test]
fn first_word_of_a_sentence() {
    word("hello world", "hello");
    word("one", "one");
    word("tab\tseparated", "tab");
    word("line\nbreak", "line");
}

#[test]
fn first_word_skips_leading_whitespace() {
    word("   padded  words ", "padded");
    word("\t indented", "indented");
}

#[test]
fn first_word_of_nothing() {
    word("", "");
    word("   ", "");
}

#[test]
fn first_word_non_ascii() {
    word("héllo wörld", "héllo");
}

fn inits(name: &str, want: &str) {
    let got = initials(name);
    assert_eq!(got, want, "initials({name:?}) = {got:?}, want {want:?}");
}

#[test]
fn initials_of_names() {
    inits("Grace Brewster Hopper", "GBH");
    inits("ada lovelace", "AL");
    inits("Linus", "L");
}

#[test]
fn initials_with_extra_whitespace() {
    inits("  alan   mathison\tturing ", "AMT");
}

#[test]
fn initials_of_nothing() {
    inits("", "");
    inits("   ", "");
}

fn vowels(s: &str, want: usize) {
    let got = count_vowels(s);
    assert_eq!(got, want, "count_vowels({s:?}) = {got}, want {want}");
}

#[test]
fn counts_vowels() {
    vowels("hello world", 3);
    vowels("rhythm", 0);
    vowels("", 0);
}

#[test]
fn counts_uppercase_vowels() {
    vowels("AEIOU aeiou", 10);
    vowels("Ostrich", 2);
}

fn money(cents: u32, want: &str) {
    let got = price(cents);
    assert_eq!(got, want, "price({cents}) = {got:?}, want {want:?}");
}

#[test]
fn prices() {
    money(1205, "12.05");
    money(1250, "12.50");
    money(100, "1.00");
    money(123456, "1234.56");
}

#[test]
fn prices_below_a_euro() {
    money(7, "0.07");
    money(99, "0.99");
    money(0, "0.00");
}
