from dataclasses import dataclass
from math import inf


@dataclass
class Edge:
    target: int
    reverse: int
    capacity: int
    cost: int


def add_edge(graph, source, target, capacity, cost):
    forward = Edge(
        target,
        len(graph[target]),
        capacity,
        cost,
    )

    backward = Edge(
        source,
        len(graph[source]),
        0,
        -cost,
    )

    graph[source].append(forward)
    graph[target].append(backward)

    return forward


def maximize_savings(
    savings: list[list[int]],
    capacities: list[int],
) -> list[tuple[int, int]]:

    container_count = len(savings)
    slot_count = len(capacities)

    source = 0
    container_offset = 1
    slot_offset = container_offset + container_count
    sink = slot_offset + slot_count

    graph = [[] for _ in range(sink + 1)]
    assignments = {}

    for i in range(container_count):
        add_edge(
            graph,
            source,
            container_offset + i,
            1,
            0,
        )

    for j, capacity in enumerate(capacities):
        add_edge(
            graph,
            slot_offset + j,
            sink,
            capacity,
            0,
        )

    for i, row in enumerate(savings):
        for j, saving in enumerate(row):
            if saving > 0 and capacities[j] > 0:
                assignments[i, j] = add_edge(
                    graph,
                    container_offset + i,
                    slot_offset + j,
                    1,
                    -saving,
                )

    while True:
        distances = [inf] * len(graph)
        previous = [None] * len(graph)

        distances[source] = 0

        for _ in range(len(graph) - 1):
            changed = False

            for node, edges in enumerate(graph):
                if distances[node] == inf:
                    continue

                for index, edge in enumerate(edges):
                    candidate = distances[node] + edge.cost

                    if (
                        edge.capacity > 0
                        and candidate < distances[edge.target]
                    ):
                        distances[edge.target] = candidate
                        previous[edge.target] = (node, index)
                        changed = True

            if not changed:
                break

        if distances[sink] == inf or distances[sink] >= 0:
            break

        node = sink

        while node != source:
            parent, edge_index = previous[node]

            edge = graph[parent][edge_index]

            edge.capacity -= 1
            graph[node][edge.reverse].capacity += 1

            node = parent

    return sorted(
        key for key, edge in assignments.items()
        if edge.capacity == 0
    )
