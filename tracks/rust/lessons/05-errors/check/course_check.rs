use ages::*;

#[test]
fn parses_ages() {
    assert_eq!(parse_age("36"), Ok(36));
    assert_eq!(parse_age(" 8 "), Ok(8));
    assert_eq!(parse_age("150"), Ok(150));
}

#[test]
fn rejects_bad_ages() {
    assert_eq!(parse_age("abc"), Err("not a number: abc".to_string()));
    assert_eq!(parse_age(""), Err("not a number: ".to_string()));
    assert_eq!(parse_age("-3"), Err("not a number: -3".to_string()));
    assert_eq!(parse_age("151"), Err("too old: 151".to_string()));
}

#[test]
fn finds_the_oldest() {
    assert_eq!(oldest(&[36, 8, 71]), Some(71));
    assert_eq!(oldest(&[]), None);
}

#[test]
fn adds_up_or_fails() {
    assert_eq!(total_age(&["1", "2", " 3"]), Ok(6));
    assert_eq!(total_age(&[]), Ok(0));
    assert_eq!(total_age(&["1", "x", "200"]), Err("not a number: x".to_string()));
    assert_eq!(total_age(&["200", "x"]), Err("too old: 200".to_string()));
}
