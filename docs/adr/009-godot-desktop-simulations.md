# ADR-009: Optional Godot desktop simulations

- **Status** Accepted
- **Date** 2026-12-02

## Context

Godot provides a desktop environment for running and developing simulations.
[ADR-001](001-zero-dependency-browser-app.md) sets the distribution requirements
for the browser application.

## Decision

Keep the Godot project in `godot/`, with its own entry point and headless tests.
Start with two Gravity & Orbits scenarios. Use Godot for presentation and input,
and implement the browser model's softened Newtonian forces and leapfrog method
in GDScript. The desktop scenarios use 2D point masses with a fixed integration
step per scenario. Bodies pass through each other at close approaches.

## Alternatives considered

A full port would require rebuilding the simulation catalogue, lessons and save
workflows before delivering a desktop release.

## Consequences

Godot is required to run the desktop project. The browser application runs as
described in ADR-001. Changes to the shared gravity equations need review in both
implementations. The desktop tests compare the lunar orbit to its Kepler period
and exercise the scene controls.
