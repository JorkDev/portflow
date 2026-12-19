from app.optimizer import maximize_savings


def test_global_optimum():
    savings = [
        [10000, 9000],
        [9500, 0],
    ]

    capacities = [1, 1]

    result = maximize_savings(savings, capacities)

    assert set(result) == {(0, 1), (1, 0)}

    assert sum(
        savings[i][j] for i, j in result
    ) == 18500


def test_slot_capacity():
    savings = [
        [1000],
        [2000],
        [3000],
    ]

    result = maximize_savings(savings, [1])

    assert result == [(2, 0)]


def test_multiple_slot_capacity():
    savings = [
        [1000],
        [2000],
        [3000],
    ]

    result = maximize_savings(savings, [2])

    assert set(result) == {(1, 0), (2, 0)}


def test_no_positive_savings():
    assert maximize_savings([[0, 0]], [1, 1]) == []


def test_unavailable_slot():
    assert maximize_savings([[5000]], [0]) == []


def test_empty_candidates():
    assert maximize_savings([], [1, 1]) == []
