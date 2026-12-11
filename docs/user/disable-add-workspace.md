---
description: "Remove the add-Workspace entries from the Web UI with the disable-add-workspace overlay."
---

# Disable adding Workspaces in the Web UI

English | [中文](disable-add-workspace.zh.md)

## Summary

Apply the `disable-add-workspace` overlay to a Web profile when operators must adopt existing Workspaces only. The overlay removes every add-Workspace entry: the sidebar add button, the "Add workspace…" menu item, and the `workspace.add` shortcut. Existing Workspaces keep opening, and the `workspace/create` RPC stays available to any client that calls it directly.

## Table of Contents

- [Enable the restriction](#enable-the-restriction)
- [Scope and limits](#scope-and-limits)
- [Dev Note](#dev-note)

-----

<a id="enable-the-restriction"></a>
## Enable the restriction

Append this patch to `$DSH_HOME/profiles/<profile>/cordis.patch.yml` of a Web profile, preserving existing entries. If `DSH_HOME` is unset, use `~/.dsh`:

```yaml
- id: directory-picker
  disabled: true
- insert:
    - id: directory-picker-browse
      name: '@deepseek-ai/dsh-host-directory-picker-browse'
```

Restart the profile after changing its patch. The patch targets the `directory-picker` row of the Web bundle and inserts the browse backend in its place. The `headless`, `sdk`, `sdk-minimal`, and `acp` profiles have no such row, so the Loader warns that the entry is not found and skips the patch there.

From a source checkout, the same patch is available in [disable-add-workspace.overlay.yml](../../apps/cli/config/examples/disable-add-workspace.overlay.yml). Inspect its effect without starting the Web server:

```sh
pnpm dsh --profile web --patch apps/cli/config/examples/disable-add-workspace.overlay.yml --dump-config
```

The composed `directory-picker` row carries `disabled: true` and a `directory-picker-browse` row follows it. Keep the overlay when launching that profile, or keep the patch in the profile file above. The [profile reference](../../apps/cli/README.md#profiles) explains patch precedence and configuration inspection.

<a id="scope-and-limits"></a>
## Scope and limits

The restriction hides the picker, not the capability: a client that calls `workspace/create` over JSON-RPC with a host path still creates the Workspace. Treat the overlay as an interface choice for attended use, not an access-control boundary.

The first run of a fresh profile still creates its default Workspace through the controller's own initialization path; the overlay only removes the user-driven picking flow.

<a id="dev-note"></a>
## Dev Note

ui-workspace gates each add entry on an occupant in its directory-flow slots. The adaptive directory picker's browser face registers those occupants only when the Host publishes a backend advertisement; disabling the `directory-picker` row removes the advertisement, and the inserted browse backend keeps the `ctx.directoryPicker` service that `workspace-controller` injects.
