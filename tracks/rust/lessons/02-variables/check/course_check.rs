use variables::*;

#[test]
fn converts_celsius() {
    for (c, want) in [
        (0, 32.0),
        (100, 212.0),
        (21, 69.8),
        (-40, -40.0),
        (37, 98.6),
    ] {
        let got = celsius_to_fahrenheit(c);
        assert!(
            (got - want).abs() < 1e-9,
            "celsius_to_fahrenheit({c}) = {got}, want {want}"
        );
    }
}

#[test]
fn describes() {
    assert_eq!(describe("Ada", 36), "Ada is 36 years old");
    assert_eq!(describe("Ken", 8), "Ken is 8 years old");
}

#[test]
fn boiling_point() {
    assert_eq!(BOILING_POINT_C, 100, "BOILING_POINT_C should be 100");
}
