export default function RewardConfetti() {
  return (
    <div className="pointer-events-none absolute inset-x-0 top-0 flex justify-center gap-3 motion-reduce:hidden" aria-hidden="true">
      {Array.from({ length: 7 }, (_, index) => (
        <span
          key={index}
          className="mt-1 h-2 w-2 rounded-sm bg-primary-200 motion-safe:animate-confetti-fall"
          style={{ animationDelay: `${index * 70}ms` }}
        />
      ))}
    </div>
  )
}
