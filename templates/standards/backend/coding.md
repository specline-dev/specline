# Backend Coding Standards

1. **Constructor injection only.** Use Lombok `@RequiredArgsConstructor` on services and filters; never `@Autowired` fields. Entities use `@Getter @Setter`, never `@Data` (its `equals`/`hashCode` breaks with Hibernate proxies).
2. **No wildcard imports, and comment only the "why".** Every import names its class (`import jakarta.persistence.*;` and static `.*` imports are forbidden). Well-named methods explain what code does; add a comment only for a hidden constraint, workaround or subtle invariant.
3. **Responses reflect persisted state, never the request.** After create or update, map the DTO from the entity returned by `save()` (or re-read from the database). Never build the response by copying request fields: that hides failed saves and drops generated ids, timestamps and database defaults.
