// The first pass captures the submerged scene and its perspective depth.
// Compare view-space distances at the interface so a shallow koi bends
// the image less than a distant stone.
export const vertexShader = `
uniform float time;
varying vec3 point;
varying float distanceToPlane;
void main(){
  point=(modelMatrix*vec4(position,1.)).xyz;
  point.y+=.55*sin(point.x*.043+time*1.12)*cos(point.z*.079-time*.91);
  vec4 eye=viewMatrix*vec4(point,1.);
  distanceToPlane=-eye.z;
  gl_Position=projectionMatrix*eye;
}`;

export const fragmentShader = `
varying vec3 point;
varying float distanceToPlane;
uniform sampler2D below, depths, sky, normals, waves;
uniform vec2 resolution, bounds, center, clipRange;
uniform vec3 sun;
uniform float time, day, dusk;
float thickness(vec2 uv){
  float d=texture2D(depths,uv).r;
  float n=clipRange.x, f=clipRange.y;
  return max(0., n*f/(f-d*(f-n))-distanceToPlane);
}
void main(){
  vec2 uv=gl_FragCoord.xy/resolution;
  vec2 p=(point.xz-center)/440.;
  vec2 tank=(point.xz-center)/bounds+.5;
  vec2 wake=texture2D(waves,tank).rg-128./255.;
  vec3 a=texture2D(normals,p*.61+time*vec2(.017,-.016)).rgb-.5;
  vec3 b=texture2D(normals,p*1.28+time*vec2(-.023,.016)).rgb-.5;
  vec3 c=texture2D(normals,p*.23+time*vec2(-.008,-.012)).rgb-.5;
  vec2 slope=(a.xy*.46+b.xy*.21+c.xy*.45)+wake*2.3;
  vec3 normal=normalize(vec3(slope.x*.23,1.,slope.y*.41));
  vec3 view=normalize(cameraPosition-point);
  vec3 ray=reflect(-view,normal);
  float path=thickness(uv);
  vec2 bent=uv+vec2(-slope.x,slope.y)*min(path,160.)*.065/resolution;
  float depth=thickness(bent);
  vec3 bed=sqrt(max(texture2D(below,bent).rgb,vec3(0.)));
  float lattice=max(0.,1.-abs(a.z+.63*b.z+.42*c.z)*7.);
  bed*=.94+.12*c.z+.16*lattice*lattice*day;
  vec3 absorption=exp(-depth*vec3(.0052,.0028,.003));
  vec3 deep=mix(vec3(.015,.06,.1),vec3(.012,.29,.31),day);
  vec3 water=bed*absorption+deep*(1.-absorption);
  vec2 skyUV=vec2(.5+ray.x*.68, .32+(ray.y-.72)*1.35);
  vec3 scene=texture2D(sky,clamp(skyUV,.002,.998)).rgb;
  float opening=1.-scene.g;
  float alignment=max(dot(ray,sun),0.);
  float beam=pow(alignment,46.);
  float shine=pow(alignment,720.);
  vec3 gold=mix(vec3(.57,.73,1.),vec3(1.,.97,.82),day);
  gold=mix(gold,vec3(1.,.58,.29),dusk);
  vec3 air=mix(vec3(.12,.28,.49),mix(vec3(.46,.78,.93),vec3(.96,.51,.32),dusk),day);
  air+=vec3(.36,.25,.2)*(scene.r-.5)+gold*.42*beam;
  vec3 mirror=mix(vec3(.028,.11,.12)*(.42+.58*day),air,opening*opening);
  float fresnel=.075+.64*pow(1.-max(0.,dot(view,normal)),1.7);
  water=mix(water,mirror,fresnel);
  water+=gold*(.23*beam+1.65*shine)*(.5+.5*opening);
  water+=gold*clamp(wake.y-wake.x*.35,-.14,.23);
  water*=1.-.48*dot(uv-.5,uv-.5);
  gl_FragColor=vec4(water,1.);
}`;
