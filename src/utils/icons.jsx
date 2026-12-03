import {
  UtensilsCrossed, Car, ShoppingBag, Film, Zap, Home,
  Heart, GraduationCap, Plane, CreditCard, MoreHorizontal,
  Coffee, Smartphone, Tv, ShoppingCart, Fuel, Tag, Music, Dumbbell, Gift
} from 'lucide-react';

export const getMerchantMeta = (title = '', category = '') => {
  const t = String(title).toLowerCase();
  const c = String(category).toLowerCase();

  if (t.includes('apple')) {
    return { name: 'Apple', subtitle: 'Technology', bg: '#1F1B16', color: '#FDFBF7', icon: Smartphone };
  }
  if (t.includes('uber') || t.includes('lyft') || t.includes('cab')) {
    return { name: 'Cab & Ride', subtitle: 'Transport', bg: '#EFE9DF', color: '#1F1B16', icon: Car };
  }
  if (t.includes('starbucks') || t.includes('coffee') || t.includes('cafe')) {
    return { name: 'Cafe', subtitle: 'Food & Drinks', bg: '#EFE9DF', color: '#1F1B16', icon: Coffee };
  }
  if (t.includes('amazon') || t.includes('shopping')) {
    return { name: 'Shopping', subtitle: 'Retail', bg: '#EFE9DF', color: '#1F1B16', icon: ShoppingCart };
  }
  if (t.includes('netflix') || t.includes('spotify') || t.includes('disney')) {
    return { name: 'Streaming', subtitle: 'Entertainment', bg: '#EFE9DF', color: '#1F1B16', icon: Tv };
  }
  if (t.includes('fuel') || t.includes('gas') || t.includes('petrol')) {
    return { name: 'Fuel', subtitle: 'Vehicle', bg: '#EFE9DF', color: '#1F1B16', icon: Fuel };
  }

  switch (c) {
    case 'food':
    case 'food & drinks':
    case 'dining':
      return { name: title || 'Dining', subtitle: 'Food & Drinks', icon: UtensilsCrossed };
    case 'transport':
      return { name: title || 'Transport', subtitle: 'Transit', icon: Car };
    case 'shopping':
      return { name: title || 'Shopping', subtitle: 'Retail', icon: ShoppingBag };
    case 'entertainment':
      return { name: title || 'Entertainment', subtitle: 'Leisure', icon: Film };
    case 'bills':
    case 'bills & utilities':
      return { name: title || 'Bills', subtitle: 'Utilities', icon: Zap };
    case 'rent':
      return { name: title || 'Rent', subtitle: 'Housing', icon: Home };
    case 'health':
      return { name: title || 'Health', subtitle: 'Medical', icon: Heart };
    case 'education':
      return { name: title || 'Education', subtitle: 'Courses', icon: GraduationCap };
    case 'travel':
      return { name: title || 'Travel', subtitle: 'Flights & Hotel', icon: Plane };
    case 'subscriptions':
      return { name: title || 'Subscription', subtitle: 'Monthly', icon: CreditCard };
    default:
      return { name: title || 'Expense', subtitle: 'General', icon: MoreHorizontal };
  }
};

const ICON_BY_KEY = {
  utensilscrossed: UtensilsCrossed,
  coffee: Coffee,
  car: Car,
  shoppingbag: ShoppingBag,
  shoppingcart: ShoppingCart,
  film: Film,
  zap: Zap,
  home: Home,
  heart: Heart,
  graduationcap: GraduationCap,
  plane: Plane,
  creditcard: CreditCard,
  smartphone: Smartphone,
  tv: Tv,
  fuel: Fuel,
  tag: Tag,
  music: Music,
  dumbbell: Dumbbell,
  gift: Gift,
  morehorizontal: MoreHorizontal,
};

export const CategoryIcon = ({ slug, icon, color, size = 16, strokeWidth = 1.5, className = '' }) => {
  const normalizedSlug = slug?.toLowerCase() || 'other';
  const normalizedIcon = icon ? String(icon).toLowerCase().replace(/[^a-z]/g, '') : '';
  const common = {
    size,
    strokeWidth,
    className,
    'aria-hidden': true,
    style: color ? { color } : undefined,
  };

  if (normalizedIcon && ICON_BY_KEY[normalizedIcon]) {
    const CustomIcon = ICON_BY_KEY[normalizedIcon];
    return <CustomIcon {...common} />;
  }

  switch (normalizedSlug) {
    case 'food':
    case 'food & drinks':
      return <UtensilsCrossed {...common} />;
    case 'transport':
      return <Car {...common} />;
    case 'shopping':
      return <ShoppingBag {...common} />;
    case 'entertainment':
      return <Film {...common} />;
    case 'bills':
    case 'bills & utilities':
      return <Zap {...common} />;
    case 'rent':
      return <Home {...common} />;
    case 'health':
      return <Heart {...common} />;
    case 'education':
      return <GraduationCap {...common} />;
    case 'travel':
      return <Plane {...common} />;
    case 'subscriptions':
      return <CreditCard {...common} />;
    default:
      return <MoreHorizontal {...common} />;
  }
};
