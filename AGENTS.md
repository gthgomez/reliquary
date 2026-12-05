# Reliquary

For visual work, start with [the world art guide](docs/design/VISUAL_BIBLE.md),
[the reference index](docs/design/VISUAL_REFERENCE_INDEX.md), and
[the runtime art inventory](docs/design/WORLD_ART_INVENTORY.md). Read the
relevant source art and inspect the actual reference images using the authorized
Drive or local workflow in the index. Follow [asset provenance](docs/ASSET_PROVENANCE.md)
and the [exploration contract](docs/implementation/IMMERSIVE_EXPLORATION.md).

Use the current [map registry](src/game/maps/registry.ts) for geometry, routes,
interactions, encounters, and registered location IDs. Keep the original atlas
and any contact sheets outside tracked files, shared evidence, and the runtime
pack. The tracked art index contains enough metadata to locate the sources
through an authorized account.

For renderer or map art changes, capture the playable scene before and after
from the same save position, world time, and viewport. Verify the real route and
interactions in addition to the matching screenshots. Use a review build and
preserve the [exact production release gate](docs/ELDERHALL_CANDIDATE.md).
