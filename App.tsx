import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Image, KeyboardAvoidingView, Linking, Platform, ScrollView, StatusBar, StyleSheet, Text as NativeText, TextInput as NativeTextInput, TouchableOpacity, View, Pressable } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold, Inter_800ExtraBold, Inter_900Black } from '@expo-google-fonts/inter';
import { Poppins_700Bold, Poppins_800ExtraBold, Poppins_900Black } from '@expo-google-fonts/poppins';
import { Image as ExpoImage } from 'expo-image';
import { useFonts } from 'expo-font';
import { AuthProvider, useAuth } from './src/context/AuthContext';
import { supabase } from './src/services/supabase';

const GREEN = '#176B43', ORANGE = '#E87924', LIGHT = '#EAF5EE', DARK = '#17211B', MUTED = '#68746B';
const PRODUCT_PAGE_SIZE = 24;
const hiddenOrdersStorageKey = (userId: string) => `@sondestone/hidden_orders/${userId}`;
const INTER_FONT_BY_WEIGHT: Record<string, string> = {
  '400': 'Inter_400Regular',
  '500': 'Inter_500Medium',
  '600': 'Inter_600SemiBold',
  '700': 'Inter_700Bold',
  '800': 'Inter_800ExtraBold',
  '900': 'Inter_900Black',
};

function Text({ style, ...props }: React.ComponentProps<typeof NativeText>) {
  const textStyle = StyleSheet.flatten(style);
  const fontFamily = textStyle?.fontFamily ??
    INTER_FONT_BY_WEIGHT[String(textStyle?.fontWeight ?? '400')] ??
    'Inter_400Regular';

  return <NativeText {...props} style={[{ fontFamily }, style]} />;
}

function TextInput({ style, ...props }: React.ComponentProps<typeof NativeTextInput>) {
  return <NativeTextInput {...props} style={[{ fontFamily: 'Inter_400Regular' }, style]} />;
}

function ProductImage({ uri, featured = false }: { uri: string | null; featured?: boolean }) {
  const [loading, setLoading] = useState(Boolean(uri));
  const [failed, setFailed] = useState(!uri);

  return (
    <View style={[s.productImageContainer, featured && s.featuredProductImageContainer]}>
      {uri && !failed && (
        <ExpoImage
          source={{ uri }}
          style={s.productImage}
          contentFit="contain"
          cachePolicy="memory-disk"
          transition={200}
          onLoad={() => setLoading(false)}
          onError={() => {
            setLoading(false);
            setFailed(true);
          }}
        />
      )}
      {(loading || failed) && (
        <View pointerEvents="none" style={s.productImageState}>
          {loading
            ? <ActivityIndicator size="small" color="#C6D0C8" />
            : <Ionicons name="image-outline" size={25} color="#AAB5AC" />}
        </View>
      )}
    </View>
  );
}

type Category = {
  id: string;
  name: string;
  slug: string;
  sort_order: number;
};

type ProductRecord = {
  id: string;
  category_id: string | null;
  name: string;
  description: string;
  unit_label: string;
  price_ugx: number;
  stock_quantity: number;
  image_url: string | null;
  is_featured: boolean;
};

type Product = {
  id: string;
  name: string;
  category: string;
  categoryId: string | null;
  price: number;
  unit: string;
  image: string | null;
  description: string;
  stock: number;
  featured: boolean;
};
type AuthScreen = 'login' | 'register' | 'phone' | 'forgot' | 'newPassword' | null;
type Cart = Record<string, number>;
type CustomerOrder = {
  id: string;
  order_number: number;
  status: string;
  fulfilment: 'delivery' | 'collection';
  total_ugx: number;
  created_at: string;
  availability_decision:
    | 'not_required'
    | 'awaiting_customer'
    | 'accepted'
    | 'declined';
  availability_decided_at: string | null;
};

type AvailabilityReview = {
  availability_status:
    | 'pending'
    | 'available'
    | 'partially_available'
    | 'unavailable';
  available_quantity: number | null;
  staff_note: string | null;
  reviewed_at: string | null;
};

type CustomerOrderItem = {
  id: string;
  product_name: string;
  unit_label: string;
  unit_price_ugx: number;
  quantity: number;
  line_total_ugx: number;
  availability: AvailabilityReview | AvailabilityReview[] | null;
};

function mapProductRows(rows: ProductRecord[], categoryRows: Category[]): Product[] {
  const categoryNames = new Map(
    categoryRows.map((item) => [item.id, item.name])
  );

  return rows.map((item) => ({
    id: item.id,
    name: item.name,
    category: categoryNames.get(item.category_id ?? '') ?? 'Other',
    categoryId: item.category_id,
    price: Number(item.price_ugx),
    unit: item.unit_label,
    image: item.image_url,
    description: item.description,
    stock: item.stock_quantity,
    featured: item.is_featured,
  }));
}

const money = (n: number) => `UGX ${n.toLocaleString('en-UG')}`;

function Button({ title, onPress, secondary = false, loading = false }: { title: string; onPress: () => void; secondary?: boolean; loading?: boolean }) {
  return <TouchableOpacity disabled={loading} onPress={onPress} style={[s.button, secondary && s.secondary, loading && { opacity: 0.65 }]}>{loading ? <ActivityIndicator color={secondary ? GREEN : '#fff'} /> : <Text style={[s.buttonText, secondary && { color: GREEN }]}>{title}</Text>}</TouchableOpacity>;
}
function Field({ label, value, setValue, placeholder, keyboardType = 'default', secure = false, passwordVisible = false, setPasswordVisible }: { label: string; value: string; setValue: (v: string) => void; placeholder: string; keyboardType?: 'default' | 'email-address' | 'phone-pad' | 'number-pad'; secure?: boolean; passwordVisible?: boolean; setPasswordVisible?: (visible: boolean) => void }) {
  const canTogglePasswordVisibility = secure && setPasswordVisible !== undefined;

  return <View style={{ marginBottom: 13 }}><Text style={s.fieldLabel}>{label}</Text><View><TextInput value={value} onChangeText={setValue} placeholder={placeholder} placeholderTextColor="#9AA39D" keyboardType={keyboardType} secureTextEntry={secure && !passwordVisible} autoCapitalize={keyboardType === 'email-address' ? 'none' : 'words'} autoCorrect={false} style={[s.input, canTogglePasswordVisibility && { paddingRight: 48 }]} />{canTogglePasswordVisibility && <TouchableOpacity onPress={() => setPasswordVisible(!passwordVisible)} accessibilityRole="button" accessibilityLabel={passwordVisible ? 'Hide password' : 'Show password'} style={{ position: 'absolute', right: 0, top: 0, bottom: 0, width: 48, alignItems: 'center', justifyContent: 'center' }}><Ionicons name={passwordVisible ? 'eye-off-outline' : 'eye-outline'} size={21} color={MUTED} /></TouchableOpacity>}</View></View>;
}

function AuthPanel({ initial, close, authenticated }: { initial: Exclude<AuthScreen, null>; close: () => void; authenticated: () => void }) {
  const { busy, error, clearError, signUpWithEmail, signInWithEmail, sendPhoneOtp, verifyPhoneOtp, requestPasswordReset, updatePassword } = useAuth();
  const [screen, setScreen] = useState<Exclude<AuthScreen, null>>(initial);
  const [name, setName] = useState(''), [email, setEmail] = useState(''), [phone, setPhone] = useState(''), [password, setPassword] = useState(''), [otp, setOtp] = useState('');
  const [loginPasswordVisible, setLoginPasswordVisible] = useState(false), [registrationPasswordVisible, setRegistrationPasswordVisible] = useState(false), [newPasswordVisible, setNewPasswordVisible] = useState(false);
  const [otpSent, setOtpSent] = useState(false), [message, setMessage] = useState('');
  const doAction = async (fn: () => Promise<void>) => { clearError(); try { await fn(); } catch { /* Display provider error below the form. */ } };
  const title = ({ login: 'Welcome back', register: 'Create your account', phone: 'Phone verification', forgot: 'Reset your password', newPassword: 'Choose a new password' } as const)[screen];
  return <SafeAreaView style={s.authSafe}><KeyboardAvoidingView style={{ flex:  1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}><ScrollView contentContainerStyle={s.authScroll} keyboardShouldPersistTaps="handled">
    <TouchableOpacity onPress={() => { if (screen === 'login' || screen === 'register') close(); else setScreen('login'); clearError(); }} style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}><Ionicons name="arrow-back" size={21} color={DARK} /><Text style={{ color: DARK }}>Back to shop</Text></TouchableOpacity>
    <View style={s.brand}><Image source={require('./assets/app-logo.png')} style={s.logo} resizeMode="contain" /><Text style={s.brandTitle}>SONDESTONE</Text><Text style={s.brandSub}>HARDWARE</Text></View>
    <Text style={s.authTitle}>{title}</Text><Text style={s.intro}>{screen === 'register' ? 'Create an account to track orders and check out faster.' : screen === 'phone' ? 'We will send a one-time code to your phone.' : screen === 'forgot' ? 'Enter your email and we will send a secure reset link.' : screen === 'newPassword' ? 'Enter the new password for your account.' : 'Sign in to manage your orders and continue to checkout.'}</Text>
    {!!error && <Text style={s.error}>{error}</Text>}{!!message && <Text style={s.success}>{message}</Text>}
    {screen === 'register' && <><Field label="Full name" value={name} setValue={setName} placeholder="Your full name" /><Field label="Email address" value={email} setValue={setEmail} placeholder="you@example.com" keyboardType="email-address" /><Field label="Phone number" value={phone} setValue={setPhone} placeholder="+2567XXXXXXXX" keyboardType="phone-pad" /><Field label="Password" value={password} setValue={setPassword} placeholder="At least 8 characters" secure passwordVisible={registrationPasswordVisible} setPasswordVisible={setRegistrationPasswordVisible} /><Button title="Create account" loading={busy} onPress={() => doAction(async () => { if (password.length < 8) throw new Error('Use a password with at least 8 characters.'); const needsConfirm = await signUpWithEmail({ email, password, fullName: name, phone }); if (needsConfirm) { setMessage('Account created. Check your email to confirm, then sign in.'); setScreen('login'); } else authenticated(); })} /><Text style={s.hint}>Use an international phone format, e.g. +256…</Text><TouchableOpacity onPress={() => { setScreen('phone'); setMessage(''); }}><Text style={s.link}>Register or sign in with phone OTP</Text></TouchableOpacity><TouchableOpacity onPress={() => setScreen('login')}><Text style={s.switch}>Already registered? <Text style={s.link}>Sign in</Text></Text></TouchableOpacity></>}
    {screen === 'login' && <><Field label="Email address" value={email} setValue={setEmail} placeholder="you@example.com" keyboardType="email-address" /><Field label="Password" value={password} setValue={setPassword} placeholder="Your password" secure passwordVisible={loginPasswordVisible} setPasswordVisible={setLoginPasswordVisible} /><TouchableOpacity onPress={() => { setScreen('forgot'); setMessage(''); }} style={{ alignSelf: 'flex-end', marginBottom: 8 }}><Text style={s.link}>Forgot password?</Text></TouchableOpacity><Button title="Sign in" loading={busy} onPress={() => doAction(async () => { await signInWithEmail(email, password); authenticated(); })} /><Button title="Continue with phone OTP" secondary onPress={() => { setScreen('phone'); setMessage(''); }} /><TouchableOpacity onPress={() => { setScreen('register'); setMessage(''); }}><Text style={s.switch}>New to Sondestone? <Text style={s.link}>Create account</Text></Text></TouchableOpacity></>}
    {screen === 'phone' && <><Field label="Phone number" value={phone} setValue={setPhone} placeholder="+2567XXXXXXXX" keyboardType="phone-pad" />{otpSent && <Field label="SMS verification code" value={otp} setValue={setOtp} placeholder="Enter the code" keyboardType="number-pad" />}{!otpSent ? <Button title="Send one-time code" loading={busy} onPress={() => doAction(async () => { await sendPhoneOtp(phone); setOtpSent(true); setMessage('Code sent. Check your SMS messages.'); })} /> : <Button title="Verify code" loading={busy} onPress={() => doAction(async () => { await verifyPhoneOtp(phone, otp); authenticated(); })} />}<Text style={s.hint}>SMS requires a phone provider configured in Supabase. Use +256… format.</Text><TouchableOpacity onPress={() => setScreen('login')}><Text style={s.switch}>Use email and password instead</Text></TouchableOpacity></>}
 
    {screen === 'forgot' && <><Field label="Email address" value={email} setValue={setEmail} placeholder="you@example.com" keyboardType="email-address" /><Button title="Send reset link" loading={busy} onPress={() => doAction(async () => { await requestPasswordReset(email); setMessage('Reset email sent. Open the link on this device to choose a new password.'); })} /></>}
    {screen === 'newPassword' && <><Field label="New password" value={password} setValue={setPassword} placeholder="At least 8 characters" secure passwordVisible={newPasswordVisible} setPasswordVisible={setNewPasswordVisible} /><Button title="Update password" loading={busy} onPress={() => doAction(async () => { if (password.length < 8) throw new Error('Use a password with at least 8 characters.'); await updatePassword(password); Alert.alert('Password updated', 'Your password has been changed.'); close(); })} /></>}
  </ScrollView></KeyboardAvoidingView></SafeAreaView>;
}

function Storefront() {
  const { user, loading, signOut } = useAuth();

  const [categories, setCategories] = useState<Category[]>([]);
  const [categoriesLoaded, setCategoriesLoaded] = useState(false);
  const [categoriesError, setCategoriesError] = useState('');
  const [products, setProducts] = useState<Product[]>([]);
  const [knownProducts, setKnownProducts] = useState<Product[]>([]);
  const [loadedCatalogQueryKey, setLoadedCatalogQueryKey] = useState('');
  const [featuredProductRows, setFeaturedProductRows] = useState<ProductRecord[]>([]);
  const [featuredLoading, setFeaturedLoading] = useState(true);
  const [featuredError, setFeaturedError] = useState('');
  const [featuredRetryCount, setFeaturedRetryCount] = useState(0);
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [catalogLoadingMore, setCatalogLoadingMore] = useState(false);
  const [catalogHasMore, setCatalogHasMore] = useState(false);
  const [catalogError, setCatalogError] = useState('');
  const [catalogRetryCount, setCatalogRetryCount] = useState(0);

  const [category, setCategory] = useState('All');
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [cart, setCart] = useState<Cart>({});
  const [quantityDrafts, setQuantityDrafts] = useState<Record<string, string>>({});
  const [tab, setTab] = useState('Home');
  const [authScreen, setAuthScreen] = useState<AuthScreen>(null);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [fulfilment, setFulfilment] = useState<'delivery' | 'collection'>('collection');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [customerNote, setCustomerNote] = useState('');
  const [checkoutLoading, setCheckoutLoading] = useState(false);

  const [orders, setOrders] = useState<CustomerOrder[]>([]);
  const [hiddenOrderIds, setHiddenOrderIds] = useState<Set<string>>(new Set());
  const [removingOrderId, setRemovingOrderId] = useState<string | null>(null);
  const [orderActionError, setOrderActionError] = useState('');
  const [ordersLoading, setOrdersLoading] = useState(false);
  const [ordersError, setOrdersError] = useState('');
  const [expandedOrderId, setExpandedOrderId] = useState<string | null>(null);
  const [orderItems, setOrderItems] = useState<Record<string, CustomerOrderItem[]>>({});
  const [orderItemsLoading, setOrderItemsLoading] = useState<Set<string>>(new Set());
  const [orderItemsErrors, setOrderItemsErrors] = useState<Record<string, string>>({});
  const visibleOrders = orders.filter((order) => !hiddenOrderIds.has(order.id));
  const catalogGenerationRef = useRef(0);
  const loadingMoreRef = useRef(false);

  const selectedCategoryId = category === 'All'
    ? null
    : categories.find((item) => item.name === category)?.id ?? null;
  const catalogQueryKey = JSON.stringify([selectedCategoryId, debouncedSearch]);

  async function loadOrderDetails(orderId: string) {
    if (orderItems[orderId] !== undefined || orderItemsLoading.has(orderId)) return;

    setOrderItemsLoading(previous => new Set(previous).add(orderId));
    setOrderItemsErrors(previous => {
      const next = { ...previous };
      delete next[orderId];
      return next;
    });

    try {
      const { data, error } = await supabase
        .from('order_items')
        .select(`
  id,
  product_name,
  unit_label,
  unit_price_ugx,
  quantity,
  line_total_ugx,
  availability:order_item_availability (
    availability_status,
    available_quantity,
    staff_note,
    reviewed_at
  )
`)
        .eq('order_id', orderId)
        .order('product_name');

      if (error) throw error;

      setOrderItems(previous => ({
        ...previous,
        [orderId]: (data ?? []) as CustomerOrderItem[],
      }));
    } catch (error) {
console.error('Could not load order items:', {
  message: error instanceof Error ? error.message : String(error),
  details: (error as any)?.details,
  hint: (error as any)?.hint,
  code: (error as any)?.code,
});      setOrderItemsErrors(previous => ({
        ...previous,
        [orderId]: error instanceof Error
          ? error.message
          : 'We could not load the products for this order. Please try again.',
      }));
    } finally {
      setOrderItemsLoading(previous => {
        const next = new Set(previous);
        next.delete(orderId);
        return next;
      });
    }
  }

  function toggleOrderDetails(orderId: string) {
    if (expandedOrderId === orderId) {
      setExpandedOrderId(null);
      return;
    }

    setExpandedOrderId(orderId);
    void loadOrderDetails(orderId);
  }
  useEffect(() => {
    const timeout = setTimeout(() => setDebouncedSearch(search), 350);
    return () => clearTimeout(timeout);
  }, [search]);

  useEffect(() => {
    let active = true;

    async function loadCategories() {
      const { data, error } = await supabase
        .from('categories')
        .select('id, name, slug, sort_order')
        .eq('is_active', true)
        .order('sort_order', { ascending: true });

      if (!active) return;

      if (error) {
        setCategoriesError(error.message || 'Could not load categories.');
      } else {
        setCategories(data ?? []);
      }

      setCategoriesLoaded(true);
    }

    loadCategories().catch((error) => {
      if (!active) return;
      setCategoriesError(
        error instanceof Error ? error.message : 'Could not load categories.'
      );
      setCategoriesLoaded(true);
    });

    return () => {
      active = false;
    };
  }, []);

 async function fetchProductPage(
  from: number,
  searchTerm: string,
  categoryId: string | null
 ): Promise<ProductRecord[]> {
  const { data, error } = await supabase.rpc('get_catalog_products', {
    p_from: from,
    p_page_size: PRODUCT_PAGE_SIZE,
    p_search: searchTerm,
    p_category_id: categoryId,
  });

  if (error) throw error;
  return (data ?? []) as ProductRecord[];
}
  useEffect(() => {
    let active = true;

    if (!categoriesLoaded || search !== debouncedSearch ||
        (category !== 'All' && !selectedCategoryId)) {
      return () => {
        active = false;
      };
    }

    const requestGeneration = catalogGenerationRef.current;

    async function loadFirstPage() {
      try {
        const page = await fetchProductPage(
          0,
          debouncedSearch,
          selectedCategoryId
        );
        if (!active || catalogGenerationRef.current !== requestGeneration) return;

        const productRows = mapProductRows(page, categories);
        setProducts(productRows);
        setLoadedCatalogQueryKey(catalogQueryKey);
        setKnownProducts((current) => {
          const byId = new Map(current.map((product) => [product.id, product]));
          productRows.forEach((product) => byId.set(product.id, product));
          return [...byId.values()];
        });
        setCatalogHasMore(page.length === PRODUCT_PAGE_SIZE);
      } catch (error) {
        if (!active || catalogGenerationRef.current !== requestGeneration) return;
        setCatalogError(
          error instanceof Error ? error.message : 'Could not load the catalogue.'
        );
      } finally {
        if (active && catalogGenerationRef.current === requestGeneration) {
          setCatalogLoading(false);
        }
      }
    }

    loadFirstPage();

    return () => {
      active = false;
    };
  }, [
    categoriesLoaded,
    categories,
    category,
    selectedCategoryId,
    search,
    debouncedSearch,
    catalogRetryCount,
    catalogQueryKey,
  ]);

  useEffect(() => {
    let active = true;

    async function loadFeaturedProducts() {
      setFeaturedLoading(true);
      setFeaturedError('');

      const { data, error } = await supabase
        .from('products')
        .select(
          'id, category_id, name, description, unit_label, price_ugx, stock_quantity, image_url, is_featured'
        )
        .eq('is_active', true)
        .eq('is_featured', true)
        .order('name', { ascending: true })
        .order('id', { ascending: true })
        .limit(8);

      if (!active) return;

      if (error) {
        setFeaturedError(error.message || 'Could not load featured products.');
      } else {
        setFeaturedProductRows(data ?? []);
      }

      setFeaturedLoading(false);
    }

    loadFeaturedProducts().catch((error) => {
      if (!active) return;
      setFeaturedError(
        error instanceof Error ? error.message : 'Could not load featured products.'
      );
      setFeaturedLoading(false);
    });

    return () => {
      active = false;
    };
  }, [featuredRetryCount]);

  async function loadMoreProducts() {
    if (catalogLoadingMore || loadingMoreRef.current || !catalogHasMore ||
        search !== debouncedSearch || !categoriesLoaded ||
        loadedCatalogQueryKey !== catalogQueryKey) return;

    const queryKey = catalogQueryKey;
    const requestGeneration = catalogGenerationRef.current;
    const offset = products.length;
    loadingMoreRef.current = true;
    setCatalogLoadingMore(true);
    setCatalogError('');

    try {
      const page = await fetchProductPage(offset, debouncedSearch, selectedCategoryId);
      if (catalogGenerationRef.current !== requestGeneration ||
          loadedCatalogQueryKey !== queryKey) return;

      const productRows = mapProductRows(page, categories);
      setProducts((current) => [...current, ...productRows]);
      setKnownProducts((current) => {
        const byId = new Map(current.map((product) => [product.id, product]));
        productRows.forEach((product) => byId.set(product.id, product));
        return [...byId.values()];
      });
      setCatalogHasMore(page.length === PRODUCT_PAGE_SIZE);
    } catch (error) {
      if (catalogGenerationRef.current === requestGeneration) {
        setCatalogError(
          error instanceof Error ? error.message : 'Could not load more products.'
        );
      }
    } finally {
      if (catalogGenerationRef.current === requestGeneration) {
        loadingMoreRef.current = false;
        setCatalogLoadingMore(false);
      }
    }
  }

  function resetCatalogForFilterChange() {
    catalogGenerationRef.current += 1;
    loadingMoreRef.current = false;
    setProducts([]);
    setLoadedCatalogQueryKey('');
    setCatalogHasMore(false);
    setCatalogLoading(true);
    setCatalogLoadingMore(false);
    setCatalogError('');
  }

  function retryCatalog() {
    resetCatalogForFilterChange();
    setCatalogRetryCount((count) => count + 1);
  }
  
  const categoryOptions = useMemo(
    () => ['All', ...categories.map((item) => item.name)],
    [categories]
  );

  const filteredProducts = search === debouncedSearch &&
    loadedCatalogQueryKey === catalogQueryKey
    ? products
    : [];

  const featuredProducts = useMemo(
    () =>
      mapProductRows(featuredProductRows, categories).filter((p) =>
        p.name.toLowerCase().includes(search.toLowerCase())
      ),
    [featuredProductRows, categories, search]
  );

  const cartProducts = useMemo(() => {
    const productsById = new Map(
      [...knownProducts, ...mapProductRows(featuredProductRows, categories)].map(
        (product) => [product.id, product]
      )
    );
    return [...productsById.values()];
  }, [knownProducts, featuredProductRows, categories]);

  const renderProduct = ({ item, horizontal = false }: { item: Product; horizontal?: boolean }) => (
    <View style={[s.product, horizontal && s.featuredProduct]}><ProductImage key={item.image ?? 'missing'} uri={item.image} featured={horizontal} /><Text style={[s.productCategory, horizontal && s.featuredProductCategory]}>{item.category.toUpperCase()}</Text><Text style={s.productName}>{item.name}</Text><Text style={s.price}>{money(item.price)}</Text><Text style={s.hint}>per {item.unit}</Text><TouchableOpacity style={[s.addBtn, horizontal && s.featuredAddBtn]} onPress={() => add(item.id)}><Ionicons name="add" size={17} color="#fff" /><Text style={{ color: '#fff', fontWeight: '700', fontSize: 11 }}>Add to cart</Text></TouchableOpacity></View>
  );

  const count = Object.values(cart).reduce((a, b) => a + b, 0);

  const total = cartProducts.reduce(
    (sum, p) => sum + p.price * (cart[p.id] || 0),
    0
  );

  useEffect(() => {
  let active = true;

  async function loadOrders() {
    if (!user || tab !== 'Orders') return;

    setOrdersLoading(true);
    setOrdersError('');

    const [hiddenOrderData, orderResult] = await Promise.all([
      AsyncStorage.getItem(hiddenOrdersStorageKey(user.id)),
      supabase
  .from('orders')
  .select(`
    id,
    order_number,
    status,
    fulfilment,
    total_ugx,
    created_at,
    availability_decision,
    availability_decided_at
  `)
  .eq('customer_id', user.id)
  .order('created_at', { ascending: false })
    ]);

    if (!active) return;

    if (orderResult.error) {
      setOrdersError(orderResult.error.message);
      setOrders([]);
    } else {
      const parsedHiddenOrderIds: unknown = hiddenOrderData
        ? JSON.parse(hiddenOrderData)
        : [];
      if (
        !Array.isArray(parsedHiddenOrderIds) ||
        !parsedHiddenOrderIds.every((id): id is string => typeof id === 'string')
      ) {
        throw new Error('Saved hidden-order data is invalid.');
      }

      setHiddenOrderIds(new Set(parsedHiddenOrderIds));
      setOrders((orderResult.data ?? []) as CustomerOrder[]);
    }

    setOrdersLoading(false);
  }

  loadOrders().catch((error) => {
    if (!active) return;
    setOrdersError(
      error instanceof Error ? error.message : 'Could not load your orders.'
    );
    setOrdersLoading(false);
  });

  return () => {
    active = false;
  };

}, [tab, user?.id]);

const submitAvailabilityDecision = async (
  orderId: string,
  decision: 'accepted' | 'declined'
) => {
  try {
    setOrderActionError('');

    const { error } = await supabase.rpc(
      'submit_customer_availability_decision',
      {
        p_order_id: orderId,
        p_decision: decision,
      }
    );

    if (error) {
  console.error('RPC FAILURE:', error);
  Alert.alert('Approval failed', error.message);
  return;
}

    setOrders(previous =>
      previous.map(order =>
        order.id === orderId
          ? {
              ...order,
              availability_decision: decision,
              availability_decided_at: new Date().toISOString(),
              ...(decision === 'declined'
                ? { status: 'cancelled' }
                : {}),
            }
          : order
      )
    );
  } catch (error) {
    console.error('Could not submit availability decision:', error);

    setOrderActionError(
      'We could not submit your decision. Please try again.'
    );
  }
};

  async function persistOrderRemoval(orderId: string) {
    if (!user || removingOrderId) return;

    setRemovingOrderId(orderId);
    setOrderActionError('');
    try {
      const storageKey = hiddenOrdersStorageKey(user.id);
      const savedValue = await AsyncStorage.getItem(storageKey);
      const parsedIds: unknown = savedValue ? JSON.parse(savedValue) : [];
      if (
        !Array.isArray(parsedIds) ||
        !parsedIds.every((id): id is string => typeof id === 'string')
      ) {
        throw new Error('Saved hidden-order data is invalid.');
      }

      const updatedIds = new Set<string>(parsedIds);
      updatedIds.add(orderId);
      await AsyncStorage.setItem(storageKey, JSON.stringify([...updatedIds]));
      setHiddenOrderIds(updatedIds);
      if (expandedOrderId === orderId) setExpandedOrderId(null);
    } catch (error) {
      setOrderActionError(
        error instanceof Error
          ? error.message
          : 'This order could not be hidden on this device. Please try again.'
      );
    } finally {
      setRemovingOrderId(null);
    }
  }

  if (loading) return <View style={s.center}><ActivityIndicator size="large" color={GREEN} /><Text style={s.hint}>Loading your shop…</Text></View>;
  if (authScreen) return <AuthPanel key={authScreen} initial={authScreen} close={() => setAuthScreen(null)} authenticated={() => { setAuthScreen(null); setTab('Account'); }} />;
  const add = (id: string) => setCart(old => ({ ...old, [id]: (old[id] || 0) + 1 }));
  
  const placeOrder = async () => {
  if (!user) {
    setAuthScreen('login');
    return;
  }

  if (Object.keys(cart).length === 0) {
    Alert.alert('Your cart is empty', 'Add products before checking out.');
    return;
  }

  if (fulfilment === 'delivery' && !deliveryAddress.trim()) {
    Alert.alert('Delivery address required', 'Enter where the order should be delivered.');
    return;
  }

  setCheckoutLoading(true);

  try {
    const items = Object.entries(cart).map(([id, quantity]) => ({
      id,
      quantity,
    }));

    const { data, error } = await supabase.rpc('place_order', {
      p_items: items,
      p_fulfilment: fulfilment,
      p_delivery_address: deliveryAddress.trim(),
      p_customer_note: customerNote.trim(),
    });

    if (error) throw error;

    const result = data as {
      order_id: string;
      order_number: number;
      total_ugx: number;
      status: string;
    };

    setCart({});
    setCheckoutOpen(false);
    setCustomerNote('');
    setTab('Orders');

    Alert.alert(
      'Order placed successfully',
      `Order #${result.order_number} has been created. Total: ${money(Number(result.total_ugx))}.`
    );
  } catch (error) {
    Alert.alert(
      'Could not place order',
      error instanceof Error
        ? error.message
        : 'Please try again. Your order was not confirmed.'
    );
  } finally {
    setCheckoutLoading(false);
  }
};
  const tabs = [{ name: 'Home', icon: 'home-outline' as const }, { name: 'Categories', icon: 'grid-outline' as const }, { name: 'Cart', icon: 'cart-outline' as const }, { name: 'Orders', icon: 'receipt-outline' as const }, { name: 'Account', icon: 'person-circle-outline' as const }];
  return <SafeAreaView style={s.safe}><StatusBar barStyle="dark-content" backgroundColor="#fff" />
    <View style={s.header}><Image source={require('./assets/app-logo.png')} style={s.logoSmall} resizeMode="contain" /><View style={{ flex: 1 }}><Text style={s.headerTitle}>SONDESTONE HARDWARE</Text><Text style={s.headerSub}>Skyz Plaza, Sonde Rd</Text></View><TouchableOpacity onPress={() => setTab('Cart')} style={{ padding: 8 }}><Ionicons name="cart-outline" size={25} color={GREEN} />{count > 0 && <View style={s.badge}><Text style={{ color: '#fff', fontSize: 10 }}>{count}</Text></View>}</TouchableOpacity></View>

    {(tab === 'Home' || tab === 'Categories') && <ScrollView contentContainerStyle={s.home} showsVerticalScrollIndicator={false}>
      <View style={s.hero}><View style={{ flex: 1 }}><Text style={s.eyebrow}>BUILD BETTER. BUILD WITH US.</Text><Text style={s.heroTitle}>Building with you.</Text><Text style={s.heroText}>Quality materials, fair prices, convenient collection or delivery.</Text><TouchableOpacity style={s.heroBtn} onPress={() => setTab('Categories')}><Text style={{ color: '#fff', fontWeight: '800' }}>Shop materials →</Text></TouchableOpacity></View></View>
      <View style={s.search}><Ionicons name="search-outline" size={20} color={MUTED} /><TextInput value={search} onChangeText={(value) => { resetCatalogForFilterChange(); setSearch(value); }} placeholder="Search cement, paint, iron sheets…" placeholderTextColor="#929A94" style={{ flex: 1, marginLeft: 8, color: DARK }} /></View>
      <View style={s.sectionRow}><Text style={s.sectionTitle}>Shop by category</Text><Text style={[s.hint, { color: GREEN }]}>Swipe to explore</Text></View><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>{categoryOptions.map(c => <TouchableOpacity key={c} onPress={() => { if (category !== c) { resetCatalogForFilterChange(); setCategory(c); } setTab('Categories'); }} style={[s.cat, category === c && s.catActive]}><Text style={{ color: category === c ? '#fff' : '#59655D', fontSize: 12, fontWeight: '700' }}>{c}</Text></TouchableOpacity>)}</ScrollView>
      {!!categoriesError && <Text style={s.error}>Could not load categories: {categoriesError}</Text>}
      <View style={s.sectionRow}><Text style={s.sectionTitle}>Featured products</Text><View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}><Text style={s.hint}>{featuredProducts.length} items</Text><Ionicons name="arrow-forward" size={16} color={GREEN} /></View></View><FlatList data={featuredProducts} horizontal showsHorizontalScrollIndicator={false} keyExtractor={p => p.id} contentContainerStyle={{ gap: 12 }} ListEmptyComponent={<Text style={s.hint}>{featuredLoading ? 'Loading featured products…' : featuredError ? `Could not load featured products: ${featuredError}` : 'No featured products match your search.'}</Text>} renderItem={({ item }) => renderProduct({ item, horizontal: true })} />
      {!!featuredError && <TouchableOpacity accessibilityRole="button" onPress={() => setFeaturedRetryCount((count) => count + 1)}><Text style={[s.link, { textAlign: 'left', marginTop: 6 }]}>Retry loading featured products</Text></TouchableOpacity>}
      <View style={s.sectionRow}><Text style={s.sectionTitle}>{category === 'All' ? 'All products' : category}</Text><Text style={s.hint}>{filteredProducts.length} items</Text></View><FlatList data={filteredProducts} numColumns={2} scrollEnabled={false} keyExtractor={p => p.id} columnWrapperStyle={{ gap: 12, marginBottom: 12 }} ListEmptyComponent={<Text style={s.hint}>{catalogLoading || search !== debouncedSearch ? 'Loading products…' : catalogError ? `Could not load products: ${catalogError}` : 'No products match your search.'}</Text>} renderItem={renderProduct} />
      {!!catalogError && filteredProducts.length > 0 && <Text style={s.error}>Could not load more products: {catalogError}</Text>}
      {(catalogHasMore || catalogError) && (filteredProducts.length > 0 || !!catalogError) && <TouchableOpacity accessibilityRole="button" disabled={catalogLoadingMore || catalogLoading} onPress={() => filteredProducts.length > 0 && catalogHasMore ? loadMoreProducts() : retryCatalog()} style={s.loadMoreButton}>{catalogLoadingMore || catalogLoading ? <ActivityIndicator color={GREEN} /> : <Text style={s.loadMoreText}>{catalogError ? 'Retry loading products' : 'Load more products'}</Text>}</TouchableOpacity>}
      <View style={s.delivery}><Ionicons name="car-outline" size={23} color={GREEN} /><View style={{ flex: 1 }}><Text style={{ fontWeight: '800', color: DARK }}>Delivery or collection</Text><Text style={s.hint}>Choose what works best when placing your order.</Text></View></View>
    </ScrollView>}

    {tab === 'Account' && <ScrollView contentContainerStyle={s.account}><View style={s.avatar}><Ionicons name="person" size={33} color={GREEN} /></View><Text style={s.accountTitle}>{user ? (user.user_metadata?.full_name || 'Your account') : 'Your account'}</Text><Text style={s.hint}>{user?.email || user?.phone || 'Sign in to manage your orders and details.'}</Text>{user ? <><View style={s.accountCard}><Text style={{ fontWeight: '800', color: DARK }}>Signed in</Text><Text style={s.hint}>Your session is saved securely on this device.</Text></View><Button title="Sign out" onPress={() => signOut().catch(() => Alert.alert('Could not sign out', 'Please try again.'))} /></> : <><Button title="Sign in" onPress={() => setAuthScreen('login')} /><Button title="Create account" secondary onPress={() => setAuthScreen('register')} /><TouchableOpacity onPress={() => setAuthScreen('phone')}><Text style={s.link}>Continue with phone OTP</Text></TouchableOpacity></>}<View style={s.accountCard}><Text style={{ fontWeight: '800', color: DARK }}>My orders</Text><Text style={s.hint}>Order history will appear here when order management is connected.</Text></View></ScrollView>}

    
    {tab === 'Cart' && (
    <ScrollView contentContainerStyle={s.cart}>
    {!checkoutOpen ? (
      <>
        <Text style={s.sectionTitle}>Your cart</Text>

        {count === 0 ? (
          <View style={s.empty}>
            <Ionicons name="cart-outline" size={48} color="#A8B4AB" />
            <Text style={s.sectionTitle}>Your cart is empty</Text>
            <Button title="Browse products" onPress={() => setTab('Home')} />
          </View>
        ) : (
          <>
            {cartProducts.filter(p => cart[p.id]).map(p => (
              <View key={p.id} style={s.cartLine}>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontWeight: '700', color: DARK }}>{p.name}</Text>
                  <Text style={s.hint}>
                    {money(p.price)} × {cart[p.id]}
                  </Text>
                </View>

                <TouchableOpacity
                  style={s.qty}
                  onPress={() => setCart(old => {
                    const n = { ...old };
                    if (n[p.id] <= 1) delete n[p.id];
                    else n[p.id]--;
                    return n;
                  })}
                  accessibilityRole="button"
                  accessibilityLabel={`Remove one ${p.name}`}
                >
                  <Ionicons name="remove" color={GREEN} size={18} />
                </TouchableOpacity>

                <TextInput
                  accessibilityLabel={`Quantity for ${p.name}`}
                  accessibilityHint="Enter the number of products to add to your cart"
                  keyboardType="number-pad"
                  returnKeyType="done"
                  selectTextOnFocus
                  value={quantityDrafts[p.id] ?? String(cart[p.id])}
                  onChangeText={(value) => {
                    const quantity = value.replace(/\D/g, '');
                    setQuantityDrafts(old => ({ ...old, [p.id]: quantity }));
                    const parsedQuantity = Number(quantity);
                    if (quantity && Number.isSafeInteger(parsedQuantity) && parsedQuantity > 0) {
                      setCart(old => ({ ...old, [p.id]: parsedQuantity }));
                    }
                  }}
                  onBlur={() => {
                    const draft = quantityDrafts[p.id];
                    setQuantityDrafts(old => {
                      const next = { ...old };
                      delete next[p.id];
                      return next;
                    });
                    if (draft !== undefined && draft !== '' && Number(draft) === 0) {
                      setCart(old => {
                        const next = { ...old };
                        delete next[p.id];
                        return next;
                      });
                    }
                  }}
                  style={s.quantityInput}
                />

                <TouchableOpacity
                  style={s.qty}
                  onPress={() => add(p.id)}
                  accessibilityRole="button"
                  accessibilityLabel={`Add one ${p.name}`}
                >
                  <Ionicons name="add" color={GREEN} size={18} />
                </TouchableOpacity>
              </View>
            ))}

            <View style={s.total}>
              <Text style={{ fontWeight: '700' }}>Subtotal</Text>
              <Text style={s.price}>{money(total)}</Text>
            </View>

            <Text style={s.hint}>
              No in-app payments. Confirm payment and delivery arrangements with the shop.
            </Text>

            <Button
              title={user ? 'Continue to checkout' : 'Sign in to checkout'}
              onPress={() => {
                if (!user) setAuthScreen('login');
                else setCheckoutOpen(true);
              }}
            />

            {!user && (
              <Text style={s.hint}>
                Browse products and build your cart without signing in.
              </Text>
            )}
          </>
        )}
      </>
    ) : (
      <>
        <Text style={s.sectionTitle}>Checkout</Text>
        <Text style={[s.hint, { marginTop: 6, marginBottom: 18 }]}>
          Review your order and choose delivery or collection.
        </Text>

        <Text style={s.fieldLabel}>Fulfilment preference</Text>

        <View style={{ flexDirection: 'row', gap: 10, marginBottom: 18 }}>
          {(['collection', 'delivery'] as const).map(option => (
            <TouchableOpacity
              key={option}
              onPress={() => setFulfilment(option)}
              style={{
                flex: 1,
                padding: 13,
                borderRadius: 11,
                borderWidth: 1,
                borderColor: fulfilment === option ? GREEN : '#DDE5DE',
                backgroundColor: fulfilment === option ? LIGHT : '#fff',
                alignItems: 'center',
              }}
            >
              <Ionicons
                name={option === 'delivery' ? 'car-outline' : 'storefront-outline'}
                size={22}
                color={GREEN}
              />
              <Text style={{ color: DARK, fontWeight: '800', marginTop: 6 }}>
                {option === 'delivery' ? 'Delivery' : 'Collection'}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        {fulfilment === 'delivery' && (
          <View style={{ marginBottom: 14 }}>
            <Text style={s.fieldLabel}>Delivery address *</Text>
            <TextInput
              value={deliveryAddress}
              onChangeText={setDeliveryAddress}
              placeholder="Enter your location and delivery instructions"
              placeholderTextColor="#9AA39D"
              multiline
              textAlignVertical="top"
              style={[s.input, { minHeight: 85, paddingTop: 12 }]}
            />
          </View>
        )}

        <View style={{ marginBottom: 14 }}>
          <Text style={s.fieldLabel}>Order note (optional)</Text>
          <TextInput
            value={customerNote}
            onChangeText={setCustomerNote}
            placeholder="Any additional instructions?"
            placeholderTextColor="#9AA39D"
            multiline
            textAlignVertical="top"
            style={[s.input, { minHeight: 75, paddingTop: 12 }]}
          />
        </View>

        <View style={s.accountCard}>
          <Text style={{ color: DARK, fontWeight: '800' }}>Order summary</Text>

          {cartProducts.filter(p => cart[p.id]).map(p => (
            <View
              key={p.id}
              style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 9, gap: 12 }}
            >
              <Text style={{ flex: 1, color: DARK }}>
                {p.name} × {cart[p.id]}
              </Text>
              <Text style={{ color: DARK }}>
                {money(p.price * cart[p.id])}
              </Text>
            </View>
          ))}

          <View style={s.total}>
            <Text style={{ fontWeight: '800', color: DARK }}>Subtotal</Text>
            <Text style={s.price}>{money(total)}</Text>
          </View>

          <Text style={s.hint}>
            Delivery fee is currently UGX 0. The shop can confirm any additional charges.
          </Text>
          <Text style={s.hint}>
            Customer contact details will be taken from your saved profile.
          </Text>
        </View>

        <Button
           title="Place order"
          loading={checkoutLoading}
          onPress={placeOrder}
        />

        <Button
          title="Back to cart"
          secondary
          onPress={() => setCheckoutOpen(false)}
        />
      </>
    )}
  </ScrollView>
)}


    
{tab === 'Orders' && (
  <ScrollView contentContainerStyle={s.cart}>
    <Text style={s.sectionTitle}>Your orders</Text>

    {!user ? (
      <View style={s.empty}>
        <Ionicons name="receipt-outline" size={45} color={GREEN} />
        <Text style={s.hint}>Sign in to view your order history.</Text>
        <Button title="Sign in" onPress={() => setAuthScreen('login')} />
      </View>
    ) : ordersLoading ? (
      <View style={s.empty}>
        <ActivityIndicator size="large" color={GREEN} />
        <Text style={s.hint}>Loading your orders…</Text>
      </View>
    ) : ordersError ? (
      <View style={s.accountCard}>
        <Text style={s.error}>Could not load orders: {ordersError}</Text>
        <Text style={s.hint}>
          Check your orders table's SELECT permissions and row-level security policies.
        </Text>
      </View>
    ) : visibleOrders.length === 0 ? (
      <View style={s.empty}>
        <Ionicons name="receipt-outline" size={45} color="#A8B4AB" />
        <Text style={s.sectionTitle}>{orders.length === 0 ? 'No orders yet' : 'No orders to show'}</Text>
        <Text style={s.hint}>
          {orders.length === 0
            ? 'Your completed checkouts will appear here.'
            : 'Your orders are hidden on this device. They remain available in the shop system.'}
        </Text>
        <Button title="Browse products" onPress={() => setTab('Home')} />
      </View>
    ) : (
      <>
      {!!orderActionError && <Text style={[s.error, { marginBottom: 12 }]}>{orderActionError}</Text>}
      {visibleOrders.map(order => {
  const isExpanded = expandedOrderId === order.id;
  const items = orderItems[order.id] ?? [];

  return (
    <View key={order.id} style={s.accountCard}>
      <View
        style={{
          flexDirection: 'row',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 10,
        }}
      >
        <Text style={{ color: DARK, fontWeight: '900', fontSize: 16 }}>
          Order #{order.order_number}
        </Text>

        <Text
          style={{
            color: GREEN,
            fontWeight: '800',
            textTransform: 'capitalize',
            flexShrink: 1,
            textAlign: 'right',
          }}
        >
          {order.status.replace(/_/g, ' ')}
        </Text>
      </View>

      <Text style={[s.hint, { marginTop: 8 }]}>
        {order.fulfilment === 'delivery' ? 'Delivery' : 'Collection'}
      </Text>

      <Text style={s.hint}>
        Placed on {new Date(order.created_at).toLocaleDateString()}
      </Text>

      <View style={s.total}>
        <Text style={{ color: DARK, fontWeight: '800' }}>Total</Text>
        <Text style={s.price}>{money(Number(order.total_ugx))}</Text>
      </View>

      {order.availability_decision === 'awaiting_customer' && (
  <View
    style={{
      marginTop: 14,
      padding: 12,
      backgroundColor: '#FFF8E8',
      borderRadius: 10,
      borderWidth: 1,
      borderColor: '#F0D9A7',
      gap: 10,
    }}
  >
    <Text style={{ color: '#8A5A00', fontWeight: '900', fontSize: 15 }}>
      Your approval is needed
    </Text>

    <Text style={{ color: DARK, fontSize: 13, lineHeight: 19 }}>
      Some products in your order are partially available or unavailable.
      Please review the availability details below and choose how you would
      like us to proceed.
    </Text>

    <Button
  title="Accept Changes"
  onPress={() => {
    const message =
      'You agree to proceed with the available quantities shown.';

    if (Platform.OS === 'web') {
      if (window.confirm(message)) {
        void submitAvailabilityDecision(order.id, 'accepted');
      }
      return;
    }

    Alert.alert(
      'Accept order changes?',
      message,
      [
        { text: 'Go back', style: 'cancel' },
        {
          text: 'Accept Changes',
          onPress: () => {
            void submitAvailabilityDecision(order.id, 'accepted');
          },
        },
      ]
    );
  }}
/>

<Button
  title="Decline Order"
  onPress={() => {
    const message = 'This will cancel your order.';

    if (Platform.OS === 'web') {
      if (window.confirm(message)) {
        void submitAvailabilityDecision(order.id, 'declined');
      }
      return;
    }

    Alert.alert(
      'Decline this order?',
      message,
      [
        { text: 'Keep Order', style: 'cancel' },
        {
          text: 'Decline Order',
          style: 'destructive',
          onPress: () => {
            void submitAvailabilityDecision(order.id, 'declined');
          },
        },
      ]
    );
  }}
/>
  </View>
)}

      <Pressable
        onPress={() => toggleOrderDetails(order.id)}
        style={{
          marginTop: 14,
          paddingVertical: 10,
          borderTopWidth: 1,
          borderTopColor: '#E4EAE5',
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
        }}
      >
        <Text style={{ color: GREEN, fontWeight: '800' }}>
          {isExpanded ? 'Hide order details' : 'View order details'}
        </Text>

        <Ionicons
          name={isExpanded ? 'chevron-up' : 'chevron-down'}
          size={20}
          color={GREEN}
        />
      </Pressable>

      {isExpanded && (
        <View style={{ marginTop: 6, gap: 12 }}>
          {orderItemsLoading.has(order.id) ? (
            <ActivityIndicator color={GREEN} />
          ) : orderItemsErrors[order.id] ? (
            <View style={{ gap: 8 }}>
              <Text style={s.error}>
                Could not load order details: {orderItemsErrors[order.id]}
              </Text>
              <TouchableOpacity
                accessibilityRole="button"
                onPress={() => { void loadOrderDetails(order.id); }}
              >
                <Text style={s.link}>Try again</Text>
              </TouchableOpacity>
            </View>
          ) : items.length === 0 ? (
            <Text style={s.hint}>No product details found for this order.</Text>
          ) : (
            items.map(item => (
              <View
                key={item.id}
                style={{
                  flexDirection: 'row',
                  justifyContent: 'space-between',
                  alignItems: 'flex-start',
                  gap: 12,
                }}
              >
                <View style={{ flex: 1 }}>
                  <Text style={{ color: DARK, fontWeight: '700' }}>
                    {item.product_name}
                  </Text>

                  <Text style={s.hint}>
                    {money(Number(item.unit_price_ugx))} × {item.quantity}
                    {item.unit_label ? ` ${item.unit_label}` : ''}
                  </Text>
                  {(() => {
                    const review = Array.isArray(item.availability)
                      ? item.availability[0]
                      : item.availability;
                    const status = review?.availability_status;
                    const isAwaitingReview = !review || status === 'pending';
                    const statusColor =
                      status === 'available'
                        ? '#16803C'
                        : status === 'partially_available'
                          ? '#B7791F'
                          : '#C62828';
                    const availableQuantity =
                      review?.available_quantity ??
                      (status === 'available' ? item.quantity : null);

                    return (
                      <View style={{ marginTop: 6 }}>
                        {isAwaitingReview ? (
                          <Text style={[s.hint, { color: MUTED }]}>
                            Awaiting review
                          </Text>
                        ) : (
                          <>
                            <Text style={{ color: statusColor, fontWeight: '800', fontSize: 12 }}>
                              {status === 'partially_available' ? 'Partially available' : status === 'available' ? 'Available' : 'Unavailable'}
                            </Text>

                            {status === 'available' && (
                              <Text style={s.hint}>
                                Available quantity: {availableQuantity}
                              </Text>
                            )}
                            {status === 'partially_available' && (
                              <Text style={s.hint}>
                                Shop can supply: {availableQuantity ?? 'Quantity not provided'}
                              </Text>
                            )}
                          </>
                        )}

                        {!!review?.staff_note?.trim() && (
                          <Text style={[s.hint, { marginTop: 3 }]}>
                            Staff note: {review.staff_note}
                          </Text>
                        )}
                      </View>
                    );
                  })()}
                </View>

                <Text style={{ color: DARK, fontWeight: '800' }}>
                  {money(Number(item.line_total_ugx))}
                </Text>
              </View>
            ))
          )}
        </View>
      )}

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Remove order ${order.order_number} from My Orders on this device`}
        disabled={removingOrderId !== null}
        onPress={() => { void persistOrderRemoval(order.id); }}
        style={{
          marginTop: 12,
          minHeight: 40,
          borderWidth: 1,
          borderColor: '#E8D6D4',
          borderRadius: 9,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 7,
          opacity: removingOrderId && removingOrderId !== order.id ? 0.55 : 1,
        }}
      >
        {removingOrderId === order.id ? (
          <ActivityIndicator size="small" color="#B42318" />
        ) : (
          <>
            <Ionicons name="trash-outline" size={16} color="#B42318" />
            <Text style={{ color: '#B42318', fontWeight: '700', fontSize: 12 }}>
              Remove from My Orders
            </Text>
          </>
        )}
      </Pressable>
    </View>
  );
})}
      </>
    )}

    <Button title="Back to shop" secondary onPress={() => setTab('Home')} />
  </ScrollView>
)}


    <View style={s.nav}>{tabs.map(t => <TouchableOpacity key={t.name} onPress={() => setTab(t.name)} style={s.navItem}><Ionicons name={t.icon} size={22} color={tab === t.name ? GREEN : '#8B958E'} />
    <Text style={[s.navLabel, tab === t.name && { color: GREEN }]}>{t.name}</Text></TouchableOpacity>)}
    </View>
  </SafeAreaView>;
}
export default function App() {
  const [fontsLoaded, fontError] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
    Inter_800ExtraBold,
    Inter_900Black,
    Poppins_700Bold,
    Poppins_800ExtraBold,
    Poppins_900Black,
  });

  if (fontError) throw fontError;
  if (!fontsLoaded) return null;

  return <SafeAreaProvider><AuthProvider><Storefront /></AuthProvider></SafeAreaProvider>;
}

const s = StyleSheet.create({
 safe: { flex: 1,
   backgroundColor: '#F5F7F3' }, 
 center: { flex: 1, 
  alignItems: 'center',
  justifyContent: 'center',
  padding: 25, gap: 12 },
  
  header: { backgroundColor: '#fff',
    paddingHorizontal: 16,
    paddingVertical: 11,
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: '#EEF1EE' },

  logoSmall: { width: 41, 
    height: 41, 
    marginRight: 10 },

  headerTitle: { color: GREEN, 
    fontSize: 13, 
    fontFamily: 'Poppins_900Black',
    fontWeight: '900' },

  headerSub: { color: ORANGE, 
      fontSize: 11, 
      marginTop: 3 },

  badge: { position: 'absolute', 
      right: 0, 
      top: 0, 
      backgroundColor: ORANGE, 
      borderRadius: 9, 
      minWidth: 17, 
      height: 17, 
      alignItems: 'center', 
      justifyContent: 'center' },

  home: { padding: 15, 
        paddingBottom: 25 },

  hero: { backgroundColor: GREEN, 
        borderRadius: 18, 
        padding: 17, 
        minHeight: 170, 
        flexDirection: 'row', 
        alignItems: 'center', 
        overflow: 'hidden' },

  eyebrow: { color: '#C6E8D0', 
          fontSize: 9, 
          fontWeight: '900', 
          letterSpacing: 1 },

  heroTitle: { color: '#fff', 
          fontSize: 23, 
          lineHeight: 28, 
          fontFamily: 'Poppins_900Black',
          fontWeight: '900', 
          marginTop: 8, 
          maxWidth: 225 },

  heroText: { color: '#E0F0E5', 
          fontSize: 12, 
          lineHeight: 18, 
          marginTop: 6, 
          maxWidth: 230 },

  heroBtn: { alignSelf: 'flex-start', 
            borderRadius: 9, 
            backgroundColor: ORANGE, 
            paddingVertical: 9, 
            paddingHorizontal: 12, 
            marginTop: 12 },

  search: { flexDirection: 'row', 
            alignItems: 'center', 
            backgroundColor: '#fff', 
            borderRadius: 12, 
            paddingHorizontal: 13, 
            height: 48, 
            marginTop: 15, 
            borderWidth: 1, 
            borderColor: '#E8ECE8' },

  sectionRow: { flexDirection: 'row', 
            alignItems: 'center', 
            justifyContent: 'space-between', 
            marginTop: 21, 
            marginBottom: 11 },

  sectionTitle: { fontSize: 17, 
            fontFamily: 'Poppins_900Black',
            fontWeight: '900', 
            color: DARK },

  hint: { color: MUTED, 
            fontSize: 11, 
            lineHeight: 16 },

  cat: { borderWidth: 1, 
            borderColor: '#DCE4DD', 
            borderRadius: 18, 
            paddingHorizontal: 15, 
            paddingVertical: 9, 
            backgroundColor: '#fff' },

  catActive: { backgroundColor: GREEN, 
            borderColor: GREEN },

  product: { flex: 1, 
             backgroundColor: '#fff', 
             borderRadius: 14, 
             padding: 9, 
             borderWidth: 1, 
                    borderColor: '#E9EDE9', 
                    overflow: 'hidden' }, 

  featuredProduct: { width: 180, 
                     flex: 0, 
                     flexBasis: 180, 
                     padding: 8 },

        productImageContainer: { width: '100%',
                                 height: 110,
                                 borderRadius: 9,
                                 backgroundColor: '#fff',
                                 overflow: 'hidden' },

  featuredProductImageContainer: { height: 76 },

                  productImage: { ...StyleSheet.absoluteFill },

             productImageState: { ...StyleSheet.absoluteFill,
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  backgroundColor: '#F7F9F7' },

                   productCategory: { color: GREEN, 
                    fontSize: 9, 
                    fontWeight: '900', 
                    letterSpacing: .5, 
                    marginTop: 9 },

  featuredProductCategory: { marginTop: 5 },

                    productName: { color: DARK, 
                      fontSize: 13, 
                      lineHeight: 18, 
                      fontWeight: '700', 
                      marginTop: 4, 
                      minHeight: 36 },

                    price: { color: GREEN, 
                      fontSize: 13, 
                      fontWeight: '900', 
                      marginTop: 6 },

                    addBtn: { backgroundColor: ORANGE, 
                      borderRadius: 8, 
                      paddingVertical: 9, 
                      alignItems: 'center', 
                      justifyContent: 'center', 
                      flexDirection: 'row', 
                      gap: 4, 
                      marginTop: 9 },

  featuredAddBtn: { paddingVertical: 7, 
                    marginTop: 6 },

  loadMoreButton: { minHeight: 44,
                    alignItems: 'center',
                    justifyContent: 'center',
                    marginTop: 4,
                    borderWidth: 1,
                    borderColor: GREEN,
                    borderRadius: 10,
                    backgroundColor: '#fff' },

  loadMoreText: { color: GREEN,
                  fontSize: 13,
                  fontWeight: '700' },

                       delivery: { flexDirection: 'row', 
                        gap: 12, 
                        alignItems: 'center', 
                        backgroundColor: LIGHT, 
                        borderRadius: 13, 
                        padding: 14, 
                        marginTop: 5 },

                        nav: { flexDirection: 'row', 
                          backgroundColor: '#fff', 
                          paddingTop: 9, 
                          paddingBottom: Platform.OS === 'ios' ? 19 : 9, 
                          borderTopWidth: 1, 
                          borderTopColor: '#E8ECE8', 
                          justifyContent: 'space-around' },

                         navItem: { alignItems: 'center', 
                          justifyContent: 'center', 
                          minWidth: 53, gap: 4 },

                          navLabel: { color: '#8B958E', 
                            fontSize: 9, 
                            fontWeight: '700' },

                          account: { padding: 23, 
                            alignItems: 'center', 
                            flexGrow: 1 },

                          avatar: { width: 76, 
                              height: 76, 
                              borderRadius: 38, 
                              backgroundColor: LIGHT, 
                              alignItems: 'center', 
                              justifyContent: 'center', 
                              marginTop: 25 }, 

                          accountTitle: { fontSize: 22, 
                            fontFamily: 'Poppins_900Black',
                            fontWeight: '900', 
                            color: DARK, 
                            marginTop: 14, 
                            marginBottom: 5 },

                          accountCard: { width: '100%', 
                            padding: 15, 
                            borderWidth: 1, 
                            borderColor: '#E5EBE6', 
                            backgroundColor: '#fff', 
                            borderRadius: 13, 
                            marginTop: 17, 
                            gap: 5 },

                          cart: { padding: 18, 
                            paddingBottom: 35, 
                            flexGrow: 1 },

                          empty: { alignItems: 'center', 
                            paddingVertical: 65, 
                            gap: 12 },

                          cartLine: { flexDirection: 'row', 
                            alignItems: 'center', 
                            gap: 10, 
                            backgroundColor: '#fff', 
                            padding: 13, 
                            borderRadius: 12, 
                            marginTop: 10, 
                            borderWidth: 1, 
                            borderColor: '#E8ECE8' },

                          qty: { width: 30, 
                            height: 30, 
                            borderRadius: 9, 
                            backgroundColor: LIGHT, 
                            alignItems: 'center', 
                            justifyContent: 'center' },

                          quantityInput: { width: 48,
                            height: 36,
                            borderWidth: 1,
                            borderColor: '#D5E0D7',
                            borderRadius: 8,
                            color: DARK,
                            textAlign: 'center',
                            paddingVertical: 0,
                            paddingHorizontal: 2 },

                          total: { flexDirection: 'row', 
                            justifyContent: 'space-between', 
                            marginTop: 22, 
                            paddingVertical: 15, 
                            borderTopWidth: 1, 
                            borderTopColor: '#E3E9E4' },

                          authSafe: { flex: 1, 
                            backgroundColor: '#fff' },

                          authScroll: { flexGrow: 1, 
                            paddingHorizontal: 24, 
                            paddingTop: 18, 
                            paddingBottom: 35 },

                          brand: { alignItems: 'center', 
                            marginTop: 27, 
                            marginBottom: 25 },

                          logo: { width: 58, 
                            height: 58, 
                            marginBottom: 10 },

                          brandTitle: { color: DARK, 
                            fontSize: 16, 
                            fontFamily: 'Poppins_900Black',
                            fontWeight: '900', 
                            letterSpacing: 1.4 },

                          brandSub: { color: GREEN, 
                            fontSize: 10, 
                            fontWeight: '900', 
                            letterSpacing: 3, 
                            marginTop: 3 },

                          authTitle: { color: DARK, 
                            fontSize: 25, 
                            fontFamily: 'Poppins_900Black',
                            fontWeight: '900' },

                          intro: { color: MUTED, 
                            fontSize: 13, 
                            lineHeight: 19, 
                            marginTop: 7, 
                            marginBottom: 17 },

                          fieldLabel: { color: DARK, 
                            fontSize: 12, 
                            fontWeight: '800', 
                            marginBottom: 7 },

                          input: { borderWidth: 1, 
                            borderColor: '#DDE5DE', 
                            backgroundColor: '#FBFCFB', 
                            height: 49, 
                            borderRadius: 11, 
                            paddingHorizontal: 13, 
                            fontFamily: 'Inter_400Regular',
                            color: DARK, 
                            fontSize: 14 },

                          button: { minHeight: 48, 
                            borderRadius: 11, 
                            backgroundColor: ORANGE, 
                            alignItems: 'center', 
                            justifyContent: 'center', 
                            paddingHorizontal: 15, 
                            marginTop: 9 },

                          secondary: { backgroundColor: '#fff', 
                            borderWidth: 1, 
                            borderColor: GREEN },

                          buttonText: { color: '#fff', 
                            fontSize: 14, 
                            fontWeight: '900' },

                          link: { color: GREEN, 
                            fontWeight: '900', 
                            fontSize: 12,
                            textAlign: 'center', 
                            marginTop: 15 },

                          switch: { color: MUTED, 
                            fontSize: 12, 
                            textAlign: 'center', 
                            marginTop: 18 },

                          error: { color: '#B42318', 
                            backgroundColor: '#FEF3F2', 
                            borderRadius: 9, 
                            padding: 11, 
                            fontSize: 12, 
                            marginBottom: 13, 
                            lineHeight: 17 },

                          success: { color: GREEN, 
                            backgroundColor: LIGHT, 
                            borderRadius: 9, 
                            padding: 11, 
                            fontSize: 12, 
                            marginBottom: 13, 
                            lineHeight: 17 },

});
