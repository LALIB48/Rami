/** Coup refusé par les règles. Le message est fait pour être montré au joueur. */
export class ErreurRegle extends Error {
  override name = 'ErreurRegle';
}
