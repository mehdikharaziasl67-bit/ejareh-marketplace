import React from 'react';
import {
  Bike,
  Camera,
  Car,
  Coffee,
  Home,
  Laptop,
  Monitor,
  Music,
  Package,
  Wrench,
} from 'lucide-react';

export const CategoryIcon: React.FC<{ name: string; className?: string }> = ({
  name,
  className = 'w-5 h-5',
}) => {
  switch (name) {
    case 'Home':
      return <Home className={className} />;
    case 'Car':
      return <Car className={className} />;
    case 'Laptop':
      return <Laptop className={className} />;
    case 'Camera':
      return <Camera className={className} />;
    case 'Wrench':
      return <Wrench className={className} />;
    case 'Coffee':
      return <Coffee className={className} />;
    case 'Bike':
      return <Bike className={className} />;
    case 'Music':
      return <Music className={className} />;
    case 'Monitor':
      return <Monitor className={className} />;
    default:
      return <Package className={className} />;
  }
};
