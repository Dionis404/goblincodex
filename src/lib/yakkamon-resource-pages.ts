import { ykData } from './yakkamon';
import type { Crop, ResourceNode } from '../components/yakkamon/FarmTables';
import type { FarmOptimal } from './yakkamon-farm-optimal';
type Labels=Record<string,{ru:string|null;en:string}>;
type ResourcePage={id:string;name:string;english:string;anchor:string;node?:ResourceNode;crop?:Crop;optimal:FarmOptimal};
export function resourcePages():ResourcePage[] {
  const {resourceNodes,crops,labels}=ykData<{resourceNodes:Record<string,ResourceNode>;crops:Record<string,Crop>;labels:Labels}>('world/resources.json');
  const results=ykData<{byResource:Record<string,FarmOptimal>}>('world/farm-optimal.json').byResource;
  return [...Object.entries(resourceNodes).map(([id,node])=>({id:node.resource,name:labels[node.resource]?.ru??node.resource,english:labels[node.resource]?.en??node.resource,anchor:`gather-${id}`,node,optimal:results[`gather-${id}`]})),
    ...Object.entries(crops).map(([id,crop])=>({id:crop.resource,name:labels[crop.resource]?.ru??crop.nameRu??crop.name,english:labels[crop.resource]?.en??crop.name,anchor:`crop-${id}`,crop,optimal:results[`crop-${id}`]}))].filter(page=>page.optimal);
}
export function resourcePath(id:string){return `/yakkamon/resursy/${id}`;}
