use dice::*;

#[test]
fn rolls_one_to_six() {
    let mut seen = [0u32; 7];
    for _ in 0..3000 {
        let r = roll_die();
        assert!((1..=6).contains(&r), "roll_die() gave {r}, which is not 1 to 6");
        seen[r as usize] += 1;
    }
    for face in 1..=6 {
        assert!(seen[face] > 350, "{face} came up only {} times in 3000 rolls", seen[face]);
    }
}

#[test]
fn rolls_many() {
    assert_eq!(roll_many(0), Vec::<u8>::new());
    let v = roll_many(50);
    assert_eq!(v.len(), 50);
    assert!(v.iter().all(|r| (1..=6).contains(r)));
    assert!(v.iter().any(|&r| r != v[0]), "50 rolls that are all the same: not random");
}
