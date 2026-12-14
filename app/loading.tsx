import PageSkeleton from '@/components/PageSkeleton'

/** Fallback while route segments load (pairs with Suspense around async server work). */
export default function Loading() {
  return <PageSkeleton label="Loading" />
}
