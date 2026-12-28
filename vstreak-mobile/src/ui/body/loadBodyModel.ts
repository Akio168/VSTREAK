import { Asset } from 'expo-asset';
import { File } from 'expo-file-system';

/** The bytes of the bundled body model. Jest cannot import the `.glb`, so component tests mock this module. */
export async function loadBodyModel(): Promise<ArrayBuffer> {
  const asset = Asset.fromModule(require('../../../assets/models/muscles.glb'));
  await asset.downloadAsync();
  if (!asset.localUri) throw new Error('The body model could not be loaded');
  return new File(asset.localUri).arrayBuffer();
}
