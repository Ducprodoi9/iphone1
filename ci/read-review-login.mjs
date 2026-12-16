import {writeFileSync} from 'node:fs';
import {createAscClient} from './asc-client.mjs';
import {readTarget} from './app-target.mjs';

const target=readTarget({requireAppID:true});
if(target.appID!=='6823455331') throw new Error('Only the new Public app may be inspected');
const api=createAscClient();
const versions=(await api('/v1/apps/'+target.appID+'/appStoreVersions?limit=100')).data;
const version=versions.find(v=>v.attributes.versionString===target.version && v.attributes.platform==='IOS');
if(!version) throw new Error('Review version not found');
const review=(await api('/v1/appStoreVersions/'+version.id+'/appStoreReviewDetail')).data?.attributes;
const login=review?.demoAccountName;
const password=review?.demoAccountPassword;
// Never use an existing customer or another demo account, even if ASC is edited.
if(login!=='apple-review-20261216@nguyenron.com' || !/^[A-Za-z0-9_-]{20,100}$/.test(password||'')) throw new Error('Dedicated review credentials are missing or changed');
console.log('::add-mask::'+login);
console.log('::add-mask::'+password);
writeFileSync(process.env.REVIEW_CREDENTIALS_PATH,JSON.stringify({login,password}),{mode:0o600});
console.log('Dedicated review credentials loaded privately from the new app record');
