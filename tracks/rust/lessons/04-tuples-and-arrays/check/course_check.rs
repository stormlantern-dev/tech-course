use tuples::*;

#[test]
fn finds_min_and_max() {
    for (values, want) in [
        ([3, 1, 4, 1, 5], (1, 5)),
        ([-2, -8, -3, -1, -9], (-9, -1)),
        ([7, 7, 7, 7, 7], (7, 7)),
        ([10, 9, 8, 7, 6], (6, 10)),
    ] {
        let got = min_max(values);
        assert_eq!(got, want, "min_max({values:?}) = {got:?}, want {want:?}");
    }
}

#[test]
fn averages() {
    for (values, want) in [
        ([1.0, 2.0, 3.0, 4.0], 2.5),
        ([0.0, 0.0, 0.0, 0.0], 0.0),
        ([-1.5, 1.5, 10.0, 2.0], 3.0),
    ] {
        let got = average(values);
        assert!(
            (got - want).abs() < 1e-9,
            "average({values:?}) = {got}, want {want}"
        );
    }
}

#[test]
fn counts_values_above_the_limit() {
    for (values, limit, want) in [
        ([1, 5, 10, 15, 20, 25], 10, 3),
        ([1, 2, 3, 4, 5, 6], 6, 0),
        ([1, 2, 3, 4, 5, 6], 0, 6),
        ([-5, -4, 0, 4, 5, 5], -4, 4),
    ] {
        let got = count_above(values, limit);
        assert_eq!(
            got, want,
            "count_above({values:?}, {limit}) = {got}, want {want}"
        );
    }
}

#[test]
fn count_above_is_strict() {
    let got = count_above([3, 3, 3, 4, 4, 4], 3);
    assert_eq!(got, 3, "count_above([3, 3, 3, 4, 4, 4], 3) = {got}, want 3");
}

#[test]
fn swaps_a_pair() {
    for (pair, want) in [((7, true), (true, 7)), ((-1, false), (false, -1))] {
        let got = swap(pair);
        assert_eq!(got, want, "swap({pair:?}) = {got:?}, want {want:?}");
    }
}
