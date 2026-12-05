# Reliquary world art

Start with the [reference index](VISUAL_REFERENCE_INDEX.md) and the authorized
Visual Bible RQ-DES-03. Elderhall, Binding Grove and Briar Road establish the
visual standard for the rest of the playable world. Keep Reliquary's original
creatures, location identities, lore and forest-and-gold interface.

## Scale and composition

- The world uses 32 canvas pixels per tile. Author ground paintings at 16 or
  32 native art pixels per tile. Use whole-pixel marks and nearest-neighbor
  sampling. Match the existing 3/4 overhead view and use the sprite's ground
  contact as its anchor. Keep different native sprite resolutions at a
  consistent apparent scale in the same scene.
- Give each location an identifiable landmark from its own lore. Work out its
  silhouette, ground contact and approach on the actual map. Shade raised
  objects with a lit top, upper-left key light and readable front and side
  faces. Place roughness, chips, grain and moss where they follow the
  material and wear.
- Lead toward exits, actors and interactions with changes in value, paving
  and vegetation density. Keep the path center and small actor silhouettes
  quiet. Draw irregular verges, larger masses of ground color, and small
  clusters with varied spacing. Pebbles, flowers and leaves carry less visual
  weight than a waystone, door or trail junction.
- Layer dense foreground foliage against more subdued background growth.
  Use contact shadows at roots and structures and reserve brighter leaf tips
  for spots in the light. Attach canopy art at the existing depth position and
  verify actor reveal while passing behind it.

## Regional materials

| Region | Material and light |
| --- | --- |
| Elderhall | Warm earth, irregular worn stone, slate roofs and timber. Cool down tree shadows and reserve lamp gold for occupied windows and the real lantern at night. Give doors and the north gate a clear approach. |
| Binding Grove and the woodlands | Teal-green shade, warmer bark and an open ritual clearing. Use large roots, uneven canopy walls and lower fern clusters. Trail wear, the cedar seep and the cart belong at their registered Briar Road locations. |
| Crownpool, Mirefen and the waterworks | Muted teal depths, brighter shallow rims, ochre silt and visibly rooted sedge. Masonry frames the built waterworks. Keep true shorelines, walkable crossings and encounter growth distinct. |
| Thornkeep and Westroad | Thornkeep uses dressed limestone, slate, dark iron and warm structural wood. Westroad uses lichen, compressed earth and the listening stone as a destination. |
| Ashenbarrow and the ruins | Basalt and worn shale with cool recesses, locally warm iron or candlelight, and small mineral details. Keep real entrances and inscription approaches exposed. |
| Interiors and Ashvale | Warm timber edges with material-specific grain and seams. Use worn textiles, storage and light around actual places of work or rest. Reserve violet and russet for Ashvale and keep its manor floor exits clear. |

## Playability and delivery

1. Pull the current map from [the registry](../../src/game/maps/registry.ts).
   Read the ground symbols and identify the actual exits, solid footprints,
   NPCs and encounters before sketching. Treat elevation, crossings, stairs,
   hazards and doorways as navigation claims.
2. Open the originals in [the index](VISUAL_REFERENCE_INDEX.md). Write down
   transferable qualities such as scale, silhouette, light and material.
   Design Reliquary's geometry, motifs and creatures from original shapes.
   Third-party pixels, tracing, recoloring and distinctive compositions stay
   out of production art.
3. Use the existing terrain bake for opaque paintings and low ground detail,
   and its depth-sorted pass for overhanging art. Align every authored
   element to the existing map. Keep volatile content such as NPCs, chests,
   gates, creatures and encounter indicators on their own runtime layers.
4. Apply existing day/night states where the map supports them. Keep local
   light readable at low brightness. Environmental motion belongs on actual
   habitat surfaces and needs a legible still state for the player's
   reduced-motion preference. Rain and damage in the atlas are study material
   for places with matching game states.
5. Verify in the running game on portrait, short landscape and desktop.
   Match the camera, saved position, progress flags and world time. Walk
   landmarks and crossings with keyboard and touch, check encounter cues and
   actor occlusion, and verify offline, slow-load and fallback behavior.
   Record the independent review and repairs with playable evidence.
6. Update [asset provenance](../ASSET_PROVENANCE.md) with original source
   recipes, runtime paths and meaningful geometry or anchor details. Use
   [the inventory and qualification routes](WORLD_ART_INVENTORY.md) for the
   evidence. Distinguish browser emulation, physical-device results and
   release approval.
