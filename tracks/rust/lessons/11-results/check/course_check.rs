use ages::*;

fn age(s: &str, want: Result<u32, &str>) {
    let got = parse_age(s);
    let want = want.map_err(|e| e.to_string());
    assert_eq!(got, want, "parse_age({s:?}) = {got:?}, want {want:?}");
}

fn total(list: &[&str], want: Result<u32, &str>) {
    let got = total_age(list);
    let want = want.map_err(|e| e.to_string());
    assert_eq!(got, want, "total_age(&{list:?}) = {got:?}, want {want:?}");
}

fn point(s: &str, want: Result<(i32, i32), &str>) {
    let got = parse_point(s);
    let want = want.map_err(|e| e.to_string());
    assert_eq!(got, want, "parse_point({s:?}) = {got:?}, want {want:?}");
}

#[test]
fn parses_ages() {
    age("36", Ok(36));
    age(" 8 ", Ok(8));
    age("0", Ok(0));
    age("150", Ok(150));
}

#[test]
fn rejects_text() {
    age("abc", Err("not a number: abc"));
    age("", Err("not a number: "));
    age("-3", Err("not a number: -3"));
    age(" 4x ", Err("not a number:  4x "));
}

#[test]
fn rejects_ages_over_150() {
    age("151", Err("too old: 151"));
    age(" 200", Err("too old: 200"));
}

#[test]
fn adds_up() {
    total(&["1", "2", " 3"], Ok(6));
    total(&[], Ok(0));
}

#[test]
fn stops_at_the_first_error() {
    total(&["1", "x", "200"], Err("not a number: x"));
    total(&["200", "x"], Err("too old: 200"));
}

#[test]
fn parses_points() {
    point("3,4", Ok((3, 4)));
    point(" -3 , 4 ", Ok((-3, 4)));
    point("0,0", Ok((0, 0)));
}

#[test]
fn point_without_a_comma() {
    point("3 4", Err("missing comma: 3 4"));
    point("", Err("missing comma: "));
}

#[test]
fn point_with_a_bad_number() {
    point("x,4", Err("not a number: x"));
    point("3, y ", Err("not a number: y"));
    point("3,", Err("not a number: "));
    point("1,2,3", Err("not a number: 2,3"));
}
