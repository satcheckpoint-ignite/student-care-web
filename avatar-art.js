// Profile metadata stores just the ID. Artwork always comes from this local catalog.
export const portraits = [
  ['yuzu', 'd', 'ยูซุ', 'Yuzu', 'Shiba Inu', '01-yuzu'],
  ['maple', 'd', 'เมเปิล', 'Maple', 'Beagle', '02-maple'],
  // pet-mochi belonged to a calico in the original catalog.
  ['mochi-samoyed', 'd', 'โมจิ', 'Mochi', 'Samoyed', '03-mochi'],
  ['marmalade', 'c', 'มาร์มาเลด', 'Marmalade', 'Ginger tabby', '04-marmalade'],
  ['truffle', 'c', 'ทรัฟเฟิล', 'Truffle', 'Tuxedo', '05-truffle'],
  ['mali', 'c', 'มะลิ', 'Mali', 'Calico', '06-mali'],
].map(([slug, kind, name, en, breed, file]) => ({
  id: 'pet-' + slug, kind, name, en, breed, src: './avatars/' + file + '.svg',
}));

// Resolve old choices without changing Auth on sign-in. Preserve species and similar markings.
const legacy = new Map();
for (const [target, names] of Object.entries({
  yuzu: 'waffle honey pangpond biscuit buay poppy sunny taiyo omo pookan',
  maple: 'pudding rocky pepper orbit juno teddy toby cocoa bolt benji rex dot chip belle walnut',
  'mochi-samoyed': 'sky yuki samli kai puifai linen',
  marmalade: 'latte ginger tiger ziggy apricot beat cream prikthai malt',
  truffle: 'miso kuro blue piano ink silver moomoo mok milo leo jangwa ninja chathai',
  mali: 'mochi luna milk nana pang march palette pixel lily',
})) {
  for (const name of names.split(' ')) legacy.set('pet-' + name, 'pet-' + target);
}
for (const [old, target] of Object.entries({
  cat: 'marmalade', tux: 'truffle', dog: 'yuzu', husky: 'mochi-samoyed', puppy: 'yuzu', tiger: 'marmalade',
})) legacy.set(old, 'pet-' + target);

export function resolvePortrait(userId, key) {
  const id = legacy.get(key) ?? key;
  const seed = parseInt(userId.slice(-8), 16) >>> 0;
  return portraits.find(pet => pet.id === id) ?? portraits[seed % portraits.length];
}
