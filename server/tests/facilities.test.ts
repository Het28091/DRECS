import { test } from 'node:test';
import assert from 'node:assert/strict';
process.env.NODE_ENV='test';
process.env.JWT_SECRET='test-only';
process.env.MONGODB_URI='mongodb://127.0.0.1/unused';
const {area,parseFacilities,facilityQuery,lookup}=require('../src/routes/facilities');
const origin={lat:22.3,lon:73.2,radius:5};
test('area accepts only bounded numeric origins and supported radii',()=>{
  assert.ok(area.safeParse(origin).success);
  for(const patch of [{lat:91},{lon:-181},{lat:'22'},{radius:500},{url:'https://example.test'}])
    assert.equal(area.safeParse({...origin,...patch}).success,false);
});
test('facility results are deduplicated, sorted and restricted to mapped services in range',()=>{
  const hospital={type:'node',id:1,lat:22.31,lon:73.2,tags:{amenity:'hospital',name:'Hospital'}};
  const station={type:'way',id:2,center:{lat:22.301,lon:73.2},tags:{amenity:'fire_station'}};
  const {facilities}=parseFacilities({elements:[hospital,hospital,station,null,
    {...hospital,id:3,lat:22.9},{...hospital,id:4,tags:{amenity:'cafe'}},
    {...hospital,id:5,lat:99},{...hospital,id:6,tags:{emergency:'ambulance_station'}}]},origin);
  assert.deepEqual(facilities.map((f:any)=>f.kind),['Fire station','Hospital','Ambulance station']);
  assert.ok(facilities[0].distance < facilities[1].distance);
  assert.throws(()=>parseFacilities({elements:[],remark:'timeout'},origin));
  assert.throws(()=>parseFacilities({elements:'invalid'},origin));
});

test('facility query handles areas spanning the antimeridian and poles', () => {
  assert.match(facilityQuery(origin), /bbox:/);
  for (const edge of [{lat:90}, {lat:-89.999}, {lon:180}, {lon:-179.999}]) {
    const query = facilityQuery({...origin,...edge});
    assert.match(query, /around:5000,/);
    assert.doesNotMatch(query, /bbox:|Infinity|NaN/);
  }
});

test('a gateway failure gets one retry while a provider rate limit is respected', async () => {
  let calls = 0;
  const result = await lookup(origin, async () => ++calls === 1
    ? new Response(null, {status:504})
    : Response.json({elements:[]}));
  assert.equal(calls, 2);
  assert.deepEqual(result.facilities, []);
  await assert.rejects(lookup(origin, async () => {
    calls++;
    return new Response(null, {status:429});
  }), /Provider unavailable/);
  assert.equal(calls, 3);
});

test('the local service index covers western India and preserves distance order', () => {
  const {searchDirectory} = require('../src/utils/serviceDirectory');
  const local = searchDirectory(origin);
  assert.ok(Date.parse(local.asOf));
  const {facilities} = parseFacilities(local, origin);
  assert.ok(facilities.some((row:any)=>row.kind === 'Hospital'));
  assert.ok(facilities.some((row:any)=>row.kind === 'Fire station'));
  assert.ok(facilities.every((row:any,i:number)=>row.distance <= 5 && (!i || row.distance >= facilities[i-1].distance)));
  assert.equal(searchDirectory({lat:51.5,lon:-0.1,radius:2}), null);
});
