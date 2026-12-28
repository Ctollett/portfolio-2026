// Catalogue entries for the Isolate products, in grid order (8 x 3: eight
// red, six yellow, five blue, five green, spread so no two neighbouring
// cells share a colour). The objects are invented (Midjourney, Colton), so
// the copy is too: dry catalogue language for things whose purpose nobody
// recorded.

export type Product = { src: string; label: string; kind: string; text: string };

export const PRODUCTS: Product[] = [
  {
    src: "/isolate/blue-split-pebble.jpg",
    label: "Split pebble",
    kind: "Moulded plastic",
    text: "Two halves of a glossy blue shell, parted slightly and held by a short steel spring, with a thin cord leading away from the join. Released, the halves close with a soft click.",
  },
  {
    src: "/isolate/green-shell-speaker.jpg",
    label: "Shell speaker",
    kind: "Moulded plastic",
    text: "A coiled shell of glossy green plastic, closed at the mouth, with a fine grille set into the centre of the spiral. Sound, when there is any, seems to come from further inside than the shell allows.",
  },
  {
    src: "/isolate/red-leaf-panel.jpg",
    label: "Leaf panel",
    kind: "Enamelled steel",
    text: "A square panel of red enamelled steel, its face divided by two curved seams into a pointed oval, with a single small toggle at the centre. The toggle has two positions. The enamel is chipped at one corner.",
  },
  {
    src: "/isolate/yellow-felt-socket.jpg",
    label: "Felt socket",
    kind: "Felt and chrome",
    text: "A thick disc of yellow felt with a chrome socket set into its centre. The socket is deeper than the disc is thick. No plug supplied with it has been found to fit.",
  },
  {
    src: "/isolate/green-corded-gourd.jpg",
    label: "Corded gourd",
    kind: "Ribbed rubber",
    text: "A ribbed gourd of green rubber with a short stalk, from which a cord loops away and returns. Both ends of the cord enter the gourd; there is no plug. It rests on two small rubber feet.",
  },
  {
    src: "/isolate/blue-antler-stand.jpg",
    label: "Antler stand",
    kind: "Moulded plastic",
    text: "A branched form in moulded blue plastic, standing on splayed feet, with a small round port where the branches meet. It stands steady on any level surface, whichever way it is turned.",
  },
  {
    src: "/isolate/yellow-foam-bone.jpg",
    label: "Foam bone",
    kind: "Foam",
    text: "A yellow foam form in the shape of a bone, held in a moulded yellow frame with a rubber strap across its middle. The foam is fine-grained and springs back slowly when pressed.",
  },
  {
    src: "/isolate/red-split-teardrop.jpg",
    label: "Split teardrop",
    kind: "Flocked plastic",
    text: "A low oval in red flock, divided cleanly in two along a chrome hinge. The halves open flat. The inner faces are flocked like the outside, as though it were made to be seen open.",
  },
  {
    src: "/isolate/yellow-seed-pod.jpg",
    label: "Seed pod",
    kind: "Moulded plastic",
    text: "A glossy yellow egg of moulded plastic with a seam around its lower third and a single screw head beside it. The battery hatch beneath is fixed shut. It rights itself when tipped.",
  },
  {
    src: "/isolate/red-four-bulbs.jpg",
    label: "Four bulbs",
    kind: "Moulded plastic",
    text: "Four soft red bulbs joined at a central valve. Pressing one bulb inflates the other three slightly; the air does not escape. The valve has no visible means of being opened.",
  },
  {
    src: "/isolate/green-valve-flask.jpg",
    label: "Valve flask",
    kind: "Cast resin",
    text: "A round flask of translucent green resin, sealed at the neck by a brass valve. The resin is solid throughout, so there is nothing for the valve to open into. The valve turns.",
  },
  {
    src: "/isolate/red-corded-body.jpg",
    label: "Corded body",
    kind: "Moulded plastic",
    text: "A rounded housing of red plastic in two swollen lobes, with a small black button on each and a coiled cord leaving from beneath. It rests on three rubber feet. The buttons must be pressed together.",
  },
  {
    src: "/isolate/blue-ribbed-pouch.jpg",
    label: "Ribbed pouch",
    kind: "Silicone",
    text: "A flat blue pouch of ribbed silicone around a rigid core. The ribs run lengthways and stop short of the rounded ends. The core can be felt through the wall but not removed.",
  },
  {
    src: "/isolate/red-quilted-crescent.jpg",
    label: "Quilted crescent",
    kind: "Quilted nylon",
    text: "A crescent of quilted red nylon with a zip along its inner curve. The zip opens onto a lining of the same red. Nothing is fitted inside, though the lining is worn.",
  },
  {
    src: "/isolate/blue-dial-block.jpg",
    label: "Dial block",
    kind: "Rubber",
    text: "A square block of soft blue rubber with a round dial recessed flush into its face. The dial turns freely in either direction, without stops or markings.",
  },
  {
    src: "/isolate/yellow-ribbed-ring.jpg",
    label: "Ribbed ring",
    kind: "Plastic",
    text: "A thick ring of ribbed yellow plastic, flexible enough to be squeezed into an oval. It returns to round when released. The ribs are evenly spaced except in one place.",
  },
  {
    src: "/isolate/green-quilted-pod.jpg",
    label: "Quilted pod",
    kind: "Quilted nylon",
    text: "A long pod of quilted green nylon with a zip along its seam. The quilting follows the lines of a leaf's veins. Unzipped, it lies flat, and is empty.",
  },
  {
    src: "/isolate/blue-foam-block.jpg",
    label: "Foam block",
    kind: "Foam",
    text: "A block of dense blue foam with a shallow seam around it at mid height, as though cast in two halves. It is lighter than it looks, and does not float.",
  },
  {
    src: "/isolate/red-amber-lamp.jpg",
    label: "Amber lamp",
    kind: "Plastic and steel",
    text: "A square red housing ribbed like a bellows, with a single amber lamp at the front and a threaded steel fitting beneath. The lamp lights when the housing is pressed down, and stays lit.",
  },
  {
    src: "/isolate/yellow-horseshoe.jpg",
    label: "Horseshoe",
    kind: "Terry cloth",
    text: "A horseshoe of yellow terry over a firm core, open at the base. The cloth has no seam. The core can be felt through it but not seen.",
  },
  {
    src: "/isolate/red-handled-lungs.jpg",
    label: "Handled lungs",
    kind: "Padded vinyl",
    text: "Two padded lobes of red vinyl joined down the middle, with a looped handle stitched across the top. The lobes are firm, and give slightly under the hand, like an inflated form.",
  },
  {
    src: "/isolate/yellow-jelly-cube.jpg",
    label: "Jelly cube",
    kind: "Cast resin",
    text: "A cube of translucent yellow resin, softened at the edges, with a sealed metal port on one face and a short cable. Small bubbles are held in the resin near the port.",
  },
  {
    src: "/isolate/red-perforated-dome.jpg",
    label: "Perforated dome",
    kind: "Rubber",
    text: "A red rubber dome with a ring of small perforations on its upper face and a red cord leaving from the back. Held close, a faint, even sound can be heard through the perforations.",
  },
  {
    src: "/isolate/green-felt-cone.jpg",
    label: "Felt cone",
    kind: "Felt",
    text: "A cone of dense green felt, closed at the base, about a hand high. The tip is harder than the rest, as though something were set inside it. It stands upright on any surface, and only upright.",
  },
];
