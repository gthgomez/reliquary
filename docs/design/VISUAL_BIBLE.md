# The Hollowmere visual bible

Use the private **RQ-DES-03, revision 5** and its atlas **A01–A22** for art
direction. Open the relevant frames at full size before sketching. Keep
the screenshots, credits and unedited masters in the private archive.
This guide connects those studies to the [review build](../SCENE_ART.md).
All the drawings linked here belong to that candidate. The previously
accepted game remains the comparison baseline.

## Start with what the player can see

Choose the first place where a player has to make a decision. In Binding
Grove that means seeing three different faces, the approach beneath the
oak and a way back east. Block the distant mass, the walking surface and
one near overlap in three values. Include the actual player, exit and
controls. Check the short landscape crop while there is still time to
move a bough or lengthen a shadow.

| Atlas study | What to carry into Hollowmere | What to check in play |
| --- | --- | --- |
| A01, A02, A04, A07, A12 | A large warm trunk reaches out of a blue hollow. Turn the root into a ledge of earth. Give each pact stone a chipped edge and a contact shadow. | [Grove](../../public/game/art/grove.webp) and [overlaps](../../public/game/art/grove-layers.webp). Walk behind the oak and onto the chosen stone. The mark should disappear under a boot. Find each of the three east lanes. |
| A03, A06, A11, A15 | Use the bright shallow rim to describe depth. Leave the road to the grate dry and break up the wet edge with groups of leaves. | [Crownpool](../../public/game/art/crownpool.webp). Follow the shrine approach, then the separate southwest grate. Keep the same shoreline in still and moving views. |
| A05, A08, A09, A14 | Use temperature and open space to separate planes. A broken tree against a dark wood and a pale edge on cold rock need different amounts of texture. | [Wildwood](../../public/game/art/wildwood.webp) and [the reservoir](../../public/game/art/reedcrypt_reservoir.webp). Trace the road through the trees and read the inscription, walkway and wet ground separately. |
| A10, A13, A16 | Keep an uninterrupted plane beneath the fossil. Let the seam of heat color one lip of a cold ledge. | [Ashenbarrow](../../public/game/art/ashenbarrow.webp). Walk across the fish, around the spiral shell and past the hearth. Find the grate without a label. |
| A17, A18, A19, A20 | Carry the same timber thickness and joinery from the street into a room. Put the strongest light at a real window, lamp or hearth. | [Elderhall](../../public/game/art/elderhall-layers.webp) and [the inn](../../public/game/art/inn_in.webp). Find the shop and inn by silhouette in daylight and by their signs at dusk. Walk in and out of each. |
| A21, A22 | Let a tall opening explain the direction of cool light across a worn floor. Preserve a dark recess behind the subject. | [Ashvale Manor](../../public/game/art/ashvale_manor.webp). Check the western mirror before and after the story change. Keep the stair separate from the window light. |

## Keep the drawing registered

* Work in **32 logical pixels per tile**. Place a door or tree by its
  contact point. Let its roof or crown extend beyond the solid cells.
  Use the same integer camera sample for the ground, actor and canopy.
  Keep interpolation off for pixel art. The game owns the walkable grid.
* Build an opaque ground, shallow underlays, separate solid props, actors,
  overhangs and a lighting pass. A reveal keeps the head and coat readable
  under a roof. Check that the feet stay behind the tiles. Try the same
  walk when an image fails to load. A replacement must never leave two
  trunks or a missing threshold.
* Use quiet midtones behind feet and faces. Let small bright clusters
  describe a worn rim, torn seam or leaf edge. Shadow a root where it
  meets the soil. Put the sharpest change in value where it tells the
  player which opening, face or object matters.
* Start a creature with its silhouette, two identifying marks and its
  habitat. Compare the field drawing, command pose, attack, portrait and
  field guide at their actual sizes. Keep the supporting foot planted
  as the body changes shape. A reduced-motion turn must still tell the
  player who acted, what happened and whose turn comes next.
* Check an item without its label. A bottle and salve should have
  different contours in a crowded Pack. Use the established forest,
  parchment, ink and display type in [the shared styles](../../src/styles.css).
  Pair color with a name or shape. Preserve visible focus, legible counts
  and the action beside the illustration at 200% text.

## Record the first thing that got lost

Keep the reference, original target, last accepted view and current
capture together in private review. Match position, facing, time, story
flags, camera and scale. Name the missing cue and find the first stage
where it disappeared. If the master shows the tent pole and the phone
cuts it off, fix the frame. Recheck the silhouettes at the entry
and beside the fire.

Follow the [in-game routes](../SCENE_ART.md) at 390 × 844, 844 × 390 and
1280 × 800. Also try 320 × 568 and its rotation at enlarged text, with
reduced motion, an offline restart and a previously saved journey. Record
the commit, static digest, pack digests, geometry comparison, load and
frame timings and any untested device. Have a second person or independent
reviewer compare the actual walks. Keep visual acceptance, mechanical
checks, [asset clearance](../ASSET_PROVENANCE.md) and
[release approval](../ELDERHALL_CANDIDATE.md) separate.
