use lessons::*;

fn lesson(title: &str, minutes: u32, done: bool) -> Lesson {
    Lesson { title: title.to_string(), minutes, done }
}

#[test]
fn writes_json() {
    assert_eq!(to_json(&lesson("Hello", 10, true)), r#"{"title":"Hello","minutes":10,"done":true}"#);
    assert_eq!(to_json(&lesson("Say \"hi\"", 0, false)), r#"{"title":"Say \"hi\"","minutes":0,"done":false}"#);
}

#[test]
fn reads_json() {
    let l = from_json(r#"{ "done": false, "title": "Traits", "minutes": 25 }"#).expect("valid JSON should parse");
    assert_eq!(l, lesson("Traits", 25, false));
    assert!(from_json(r#"{"title":"No minutes"}"#).is_err(), "a lesson without minutes should be an error");
    assert!(from_json("not json").is_err());
}

#[test]
fn round_trips() {
    let l = lesson("Round trip", 7, true);
    assert_eq!(from_json(&to_json(&l)).unwrap(), l);
}
