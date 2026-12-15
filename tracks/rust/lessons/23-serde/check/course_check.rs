use lessons::*;

fn lesson(title: &str, minutes: u32, done: bool, tags: &[&str], note: Option<&str>) -> Lesson {
    Lesson {
        title: title.to_string(),
        minutes,
        done,
        tags: tags.iter().map(|t| t.to_string()).collect(),
        note: note.map(|n| n.to_string()),
    }
}

#[test]
fn writes_json() {
    assert_eq!(
        to_json(&lesson("Hello", 10, true, &["intro"], None)),
        r#"{"title":"Hello","minutes":10,"done":true,"tags":["intro"],"note":null}"#
    );
    assert_eq!(
        to_json(&lesson("Say \"hi\"", 0, false, &[], Some("quotes"))),
        r#"{"title":"Say \"hi\"","minutes":0,"done":false,"tags":[],"note":"quotes"}"#
    );
}

#[test]
fn reads_json() {
    let l = from_json(r#"{ "done": false, "title": "Traits", "minutes": 25, "tags": ["traits", "std"], "note": "long" }"#)
        .expect("valid JSON should parse");
    assert_eq!(l, lesson("Traits", 25, false, &["traits", "std"], Some("long")));
}

#[test]
fn a_missing_note_is_none() {
    let l = from_json(r#"{"title":"Short","minutes":5,"done":true,"tags":[]}"#)
        .expect("a lesson without a note should parse");
    assert_eq!(l.note, None);
}

#[test]
fn rejects_bad_lessons() {
    assert!(
        from_json(r#"{"title":"No minutes","done":true,"tags":[]}"#).is_err(),
        "a lesson without minutes should be an error"
    );
    assert!(from_json("not json").is_err(), "from_json(\"not json\") should be an error");
}

#[test]
fn round_trips() {
    let l = lesson("Round trip", 7, true, &["a", "b"], Some("x"));
    assert_eq!(from_json(&to_json(&l)).unwrap(), l);
}

#[test]
fn adds_up_minutes() {
    let text = r#"[
        {"title":"A","minutes":10,"done":true,"tags":[]},
        {"title":"B","minutes":25,"done":false,"tags":["x"],"note":"n"}
    ]"#;
    assert_eq!(total_minutes(text).expect("a valid array should parse"), 35);
    assert_eq!(total_minutes("[]").expect("an empty array should parse"), 0);
    assert!(total_minutes(r#"{"title":"not an array"}"#).is_err(), "an object is not an array of lessons");
}
