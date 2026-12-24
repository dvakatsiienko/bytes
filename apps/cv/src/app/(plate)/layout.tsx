import { Plate } from '@/parts/Plate';

export default function PlateLayout(props: React.PropsWithChildren) {
  return <Plate>{ props.children }</Plate>;
}
